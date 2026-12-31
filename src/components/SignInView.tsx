import { Factory, ShieldCheck, Wrench, ClipboardCheck, ArrowRight } from 'lucide-react';

interface SignInViewProps {
  onSignIn: () => void;
  loading: boolean;
  error: string | null;
}

export default function SignInView({ onSignIn, loading, error }: SignInViewProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between">
      <header className="border-b border-slate-200 bg-white px-8 py-4 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <Factory className="h-5 w-5 text-blue-700" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            Udyog Sarathi
          </span>
        </div>
        <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
          <span>MIDC Heat-Treatment Intelligence</span>
          <span aria-hidden="true">·</span>
          <span>13 Connected Modules</span>
          <span aria-hidden="true">·</span>
          <span>Human-in-the-Loop Governance</span>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          disabled={loading}
          className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {loading ? 'Signing in...' : 'Sign in with Google'}
        </button>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="text-xs font-medium text-blue-700">
            Predict · Connect · Explain · Decide · Act · Measure
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
            Connected Industrial Intelligence for Heat-Treatment Operations
          </h1>
          <p className="text-base leading-relaxed text-slate-600 max-w-2xl">
            Unify furnace telemetry, batch quality explainability, constraint-aware production
            scheduling, maintenance lifecycle, waste vision, worker safety, and sustainability
            reporting in one PostgreSQL-backed decision-support platform.
          </p>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onSignIn}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-md bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-60"
            >
              <span>{loading ? 'Authenticating...' : 'Access Plant Workspace'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <span className="text-xs text-slate-500">
              Secured with Firebase Auth & role-based PostgreSQL access control
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white divide-y divide-slate-200">
          <div className="p-5 flex items-start gap-3.5">
            <Wrench className="h-5 w-5 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Role 1 · Worker</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Log assigned furnace readings, run batch checks, upload waste photos, update
                maintenance repairs, and report safety near-misses.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-3.5">
            <ClipboardCheck className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Role 2 · Approver / Reviewer</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Verify evidence and issue scoped Approve, Reject, or Send Back decisions across
                schedules, CAPA, maintenance, waste quotes, and safety closures.
              </p>
            </div>
          </div>

          <div className="p-5 flex items-start gap-3.5">
            <ShieldCheck className="h-5 w-5 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Role 3 · Administrator</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Monitor plant-wide KPIs, manage user permissions and SOP versions, review every
                notification, and inspect the immutable audit trail.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white px-8 py-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-4">
        <span>Udyog Sarathi · MIDC Industrial Intelligence Platform</span>
        <span>All 13 operational & AI modules synchronized to PostgreSQL</span>
      </footer>
    </div>
  );
}
