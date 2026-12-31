import { useState } from 'react';
import { CheckCircle2, RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import type { AppUser, ApprovalRequest } from '../types.ts';
import { StatusText } from './StatusText.tsx';

interface ApprovalCentreProps {
  user: AppUser;
  requests: ApprovalRequest[];
  onDecide: (
    requestId: number,
    decision: 'approved' | 'rejected' | 'send_back',
    comment: string,
    isOverride: boolean,
  ) => Promise<void>;
}

export default function ApprovalCentre({ user, requests, onDecide }: ApprovalCentreProps) {
  const [filter, setFilter] = useState<'pending' | 'all' | 'approved' | 'rejected' | 'send_back'>(
    'pending',
  );
  const [selectedId, setSelectedId] = useState<number | null>(
    requests.find((r) => r.status === 'pending')?.id ?? requests[0]?.id ?? null,
  );
  const [comment, setComment] = useState('');
  const [overrideMode, setOverrideMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;
  const rejectedCount = requests.filter((r) => r.status === 'rejected').length;
  const sentBackCount = requests.filter((r) => r.status === 'send_back').length;

  const filtered = requests.filter((r) => (filter === 'all' ? true : r.status === filter));
  const selected =
    filtered.find((r) => r.id === selectedId) ?? filtered[0] ?? requests[0] ?? null;

  const canDecideNormal =
    selected !== null && user.permissions.includes(selected.requiredPermission);
  const canOverride = user.role === 'admin' && user.permissions.includes('approval.override');

  const handleDecision = async (decision: 'approved' | 'rejected' | 'send_back') => {
    if (!selected) return;
    if (comment.trim().length < 3) {
      setErrorMsg('Please enter a decision comment or reason (minimum 3 characters).');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onDecide(selected.id, decision, comment.trim(), overrideMode);
      setComment('');
      setOverrideMode(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit decision.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Pending Review</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {pendingCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Approved</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {approvedCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Rejected</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {rejectedCount}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Sent Back</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {sentBackCount}
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ['pending', 'Pending'],
              ['all', 'All Requests'],
              ['approved', 'Approved'],
              ['rejected', 'Rejected'],
              ['send_back', 'Sent Back'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="text-xs text-slate-500">
          Human approval required · AI flags risk, authorized reviewers decide
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Request Queue */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No approval requests match this filter.
            </div>
          ) : (
            filtered.map((req) => {
              const isSelected = selected?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(req.id);
                    setErrorMsg(null);
                  }}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono">{req.requestCode}</span>
                    <StatusText status={req.status} />
                  </div>
                  <div className="mt-1.5 text-sm font-semibold text-slate-900">{req.title}</div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className="capitalize">{req.module.replace('_', ' ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>Scope: {req.requiredPermission}</span>
                    <span aria-hidden="true">·</span>
                    <span>Risk: {req.riskLevel}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Review & Decision Workspace */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-6 space-y-5">
          {!selected ? (
            <div className="text-sm text-slate-500">Select a submission to inspect evidence.</div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-xs text-slate-500 font-mono">
                    {selected.requestCode} · Entity {selected.entityCode} · Scope{' '}
                    {selected.requiredPermission}
                  </div>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900">{selected.title}</h3>
                  <div className="mt-1 text-xs text-slate-500">
                    Submitted by {selected.submittedByName} · Risk level:{' '}
                    <span className="font-medium text-slate-800 capitalize">
                      {selected.riskLevel}
                    </span>
                  </div>
                </div>
                <StatusText status={selected.status} />
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <div className="text-xs font-medium text-slate-500">Submission Summary</div>
                  <p className="mt-1 text-slate-800">{selected.summary}</p>
                </div>

                <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-xs font-medium text-slate-500">Supporting Evidence</div>
                  <p className="mt-1 text-sm text-slate-800">{selected.evidenceSummary}</p>
                </div>

                <div className="rounded-md border border-blue-200 bg-blue-50/60 p-3.5">
                  <div className="text-xs font-medium text-blue-800">
                    AI Advisory Note (Non-Binding)
                  </div>
                  <p className="mt-1 text-sm text-slate-800">{selected.aiRecommendation}</p>
                </div>
              </div>

              {selected.reviewerName && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                  Last decision by <span className="font-semibold">{selected.reviewerName}</span>:{' '}
                  <span>{selected.decisionComment}</span>
                </div>
              )}

              {user.role === 'worker' ? (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>
                    Worker accounts cannot approve, reject, or self-close submissions. Switch to an
                    Approver or Administrator role to review.
                  </span>
                </div>
              ) : (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <label className="block text-xs font-medium text-slate-700">
                    Reviewer Comment / Decision Reason (Recorded in Audit Log)
                  </label>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={3}
                    placeholder="Enter verification notes, rejection reason, or required corrections..."
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />

                  {canOverride && (
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={overrideMode}
                        onChange={(e) => setOverrideMode(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>
                        Log as Audited Administrator Override (records identity, timestamp & prior
                        state)
                      </span>
                    </label>
                  )}

                  {errorMsg && (
                    <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {errorMsg}
                    </div>
                  )}

                  {!canDecideNormal && !overrideMode && (
                    <div className="text-xs text-amber-700">
                      Your current role lacks `{selected.requiredPermission}` permission.
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={submitting || (!canDecideNormal && !overrideMode)}
                      onClick={() => handleDecision('approved')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting || (!canDecideNormal && !overrideMode)}
                      onClick={() => handleDecision('send_back')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Send Back</span>
                    </button>
                    <button
                      type="button"
                      disabled={submitting || (!canDecideNormal && !overrideMode)}
                      onClick={() => handleDecision('rejected')}
                      className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
