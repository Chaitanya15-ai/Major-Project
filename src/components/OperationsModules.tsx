import { useState, type FormEvent } from 'react';
import type { WorkspaceData } from '../types.ts';
import { StatusText } from './StatusText.tsx';
import { authFetch } from '../lib/firebase.ts';

interface OperationsModulesProps {
  activeTab: string;
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export default function OperationsModules({
  activeTab,
  data,
  onRefresh,
}: OperationsModulesProps) {
  // Module 09: Scheduling
  const [schedShift, setSchedShift] = useState('Shift C — Night Optimization Run');
  const [schedDemand, setSchedDemand] = useState(1480);
  const [schedBusy, setSchedBusy] = useState(false);

  // Module 10: Maintenance
  const [maintFindings, setMaintFindings] = useState<Record<number, string>>({});
  const [maintEvidence, setMaintEvidence] = useState<Record<number, string>>({});
  const [maintBusyId, setMaintBusyId] = useState<number | null>(null);

  // Module 11: CAPA
  const [capaForm, setCapaForm] = useState({
    ncrRef: 'NCR-025',
    batchCode: data.batches[0]?.batchCode ?? 'BCH-2026-402',
    title: '',
    rootCause: '',
    correctiveAction: '',
    preventiveAction: '',
    evidenceNotes: '',
  });
  const [capaBusy, setCapaBusy] = useState(false);

  // Module 12: Waste Logistics
  const [logisticsInputs, setLogisticsInputs] = useState<
    Record<number, { transporter: string; slip: string; weight: string }>
  >({});

  // Module 13: Safety
  const [safetyForm, setSafetyForm] = useState({
    type: 'near_miss' as 'near_miss' | 'unsafe_condition' | 'ppe_alert' | 'minor_injury',
    locationZone: 'Furnace Bay 1',
    machineCode: 'HTF-02',
    description: '',
    immediateAction: '',
    correctiveMeasure: '',
    severity: 'medium' as 'low' | 'medium' | 'high',
  });
  const [safetyBusy, setSafetyBusy] = useState(false);

  // Admin: User Creation
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    role: 'approver' as 'worker' | 'approver' | 'admin',
    department: 'Quality Department',
    assignedMachineCodes: ['HTF-01', 'HTF-02'],
  });

  // MODULE 09: INTELLIGENT PRODUCTION SCHEDULING
  if (activeTab === 'scheduling') {
    const latest = data.schedules[0];

    const handleOptimize = async () => {
      setSchedBusy(true);
      try {
        await authFetch('/api/schedules/optimize', {
          method: 'POST',
          body: JSON.stringify({
            shiftName: schedShift,
            horizonDate: new Date().toISOString().slice(0, 10),
            forecastDemandUnits: schedDemand,
          }),
        });
        await onRefresh();
      } finally {
        setSchedBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Shift Schedule Name</label>
              <input
                value={schedShift}
                onChange={(e) => setSchedShift(e.target.value)}
                className="w-64 rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Demand Units</label>
              <input
                type="number"
                value={schedDemand}
                onChange={(e) => setSchedDemand(Number(e.target.value))}
                className="w-28 rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={schedBusy}
            onClick={handleOptimize}
            className="rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
          >
            {schedBusy ? 'Optimizing Constraints...' : 'Generate Constraint-Aware Schedule'}
          </button>
        </div>

        {latest && (
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-slate-500">
                  {latest.scheduleCode} · Utilization {latest.optimizedUtilizationPct}%
                </div>
                <h3 className="text-base font-semibold text-slate-900">{latest.shiftName}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{latest.constraintsSummary}</p>
              </div>
              <StatusText status={latest.approvalStatus} />
            </div>

            {/* Visual Shift Gantt Timeline */}
            <div className="space-y-2.5 pt-2">
              {latest.slots.map((slot, i) => {
                const leftPct = Math.max(0, Math.min(80, ((slot.startHour - 12) / 10) * 100));
                const widthPct = Math.max(15, Math.min(100 - leftPct, (slot.durationHours / 10) * 100));
                return (
                  <div key={i} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <div className="col-span-3 font-mono font-medium text-slate-800">
                      {slot.machineCode} · {slot.batchCode}
                    </div>
                    <div className="col-span-9 h-7 rounded bg-slate-100 relative overflow-hidden">
                      <div
                        className="absolute top-1 bottom-1 rounded bg-blue-700 px-2 flex items-center text-[11px] font-medium text-white truncate"
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      >
                        {slot.partName} ({slot.startHour}:00, {slot.durationHours}h)
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // MODULE 10: MAINTENANCE LIFECYCLE MANAGEMENT
  if (activeTab === 'maintenance') {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          10. Maintenance Lifecycle (Alert → Work Order → Repair Evidence → Approval)
        </h3>
        <div className="divide-y divide-slate-200">
          {data.maintenanceOrders.map((order) => (
            <div key={order.id} className="py-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-semibold text-slate-900">
                  <span className="font-mono">{order.orderCode}</span> · {order.machineCode} —{' '}
                  {order.issueSummary}
                </div>
                <StatusText status={order.status} />
              </div>
              <div className="text-xs text-slate-500">
                Source: {order.sourceAlert} · Assigned to {order.assignedToName}
              </div>
              {order.workerFindings && (
                <div className="rounded-md bg-slate-50 p-3 text-xs text-slate-700">
                  Findings: {order.workerFindings}{' '}
                  {order.repairEvidence && `· Evidence: ${order.repairEvidence}`}
                </div>
              )}

              {order.status !== 'closed' && order.status !== 'pending_verification' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 pt-1">
                  <input
                    placeholder="Inspection & repair findings"
                    value={maintFindings[order.id] ?? ''}
                    onChange={(e) =>
                      setMaintFindings({ ...maintFindings, [order.id]: e.target.value })
                    }
                    className="md:col-span-5 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <input
                    placeholder="Verification evidence (e.g., Vib 1.2 mm/s)"
                    value={maintEvidence[order.id] ?? ''}
                    onChange={(e) =>
                      setMaintEvidence({ ...maintEvidence, [order.id]: e.target.value })
                    }
                    className="md:col-span-5 rounded-md border border-slate-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={maintBusyId === order.id}
                    onClick={async () => {
                      setMaintBusyId(order.id);
                      try {
                        await authFetch(`/api/maintenance/${order.id}/worker-update`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            workerFindings: maintFindings[order.id] ?? '',
                            repairEvidence: maintEvidence[order.id] ?? '',
                          }),
                        });
                        await onRefresh();
                      } finally {
                        setMaintBusyId(null);
                      }
                    }}
                    className="md:col-span-2 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    Submit Repair
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // MODULE 11: CAPA MANAGEMENT
  if (activeTab === 'capa') {
    const handleCapaSubmit = async (e: FormEvent) => {
      e.preventDefault();
      setCapaBusy(true);
      try {
        const res = await authFetch('/api/capa', {
          method: 'POST',
          body: JSON.stringify(capaForm),
        });
        if (res.ok) {
          setCapaForm({
            ncrRef: 'NCR-026',
            batchCode: data.batches[0]?.batchCode ?? 'BCH-2026-402',
            title: '',
            rootCause: '',
            correctiveAction: '',
            preventiveAction: '',
            evidenceNotes: '',
          });
          await onRefresh();
        }
      } finally {
        setCapaBusy(false);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            11. CAPA & Non-Conformity Register
          </h3>
          <div className="divide-y divide-slate-200">
            {data.capaCases.map((c) => (
              <div key={c.id} className="py-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">
                    <span className="font-mono">{c.capaCode}</span> · {c.ncrRef} ({c.batchCode})
                  </div>
                  <StatusText status={c.status} />
                </div>
                <div className="text-sm text-slate-800">{c.title}</div>
                <div className="text-xs text-slate-600">Root Cause: {c.rootCause}</div>
                <div className="text-xs text-slate-600">Corrective: {c.correctiveAction}</div>
                <div className="text-xs text-slate-500">Evidence: {c.evidenceNotes}</div>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleCapaSubmit}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
        >
          <h4 className="text-base font-semibold text-slate-900">
            Submit CAPA for Closure Review
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="NCR Ref"
              value={capaForm.ncrRef}
              onChange={(e) => setCapaForm({ ...capaForm, ncrRef: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 font-mono"
              required
            />
            <input
              placeholder="Batch Code"
              value={capaForm.batchCode}
              onChange={(e) => setCapaForm({ ...capaForm, batchCode: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 font-mono"
              required
            />
          </div>
          <input
            placeholder="Non-conformity title"
            value={capaForm.title}
            onChange={(e) => setCapaForm({ ...capaForm, title: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <textarea
            rows={2}
            placeholder="Root cause analysis..."
            value={capaForm.rootCause}
            onChange={(e) => setCapaForm({ ...capaForm, rootCause: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <textarea
            rows={2}
            placeholder="Immediate corrective action..."
            value={capaForm.correctiveAction}
            onChange={(e) => setCapaForm({ ...capaForm, correctiveAction: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <textarea
            rows={2}
            placeholder="Systemic preventive action..."
            value={capaForm.preventiveAction}
            onChange={(e) => setCapaForm({ ...capaForm, preventiveAction: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            placeholder="Supporting evidence reference"
            value={capaForm.evidenceNotes}
            onChange={(e) => setCapaForm({ ...capaForm, evidenceNotes: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <button
            type="submit"
            disabled={capaBusy}
            className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            {capaBusy ? 'Submitting...' : 'Submit CAPA for Approval'}
          </button>
        </form>
      </div>
    );
  }

  // MODULE 12: WASTE TRANSACTION & LOGISTICS
  if (activeTab === 'waste_logistics') {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          12. Waste Transaction & Dispatch Reconciliation
        </h3>
        <div className="divide-y divide-slate-200">
          {data.wasteLots.map((lot) => {
            const inputs = logisticsInputs[lot.id] ?? {
              transporter: lot.transporterName,
              slip: lot.weighbridgeSlipRef || 'WB-45012',
              weight: String(lot.quantityKg),
            };
            return (
              <div key={lot.id} className="py-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">
                    <span className="font-mono">{lot.lotCode}</span> · {lot.wasteType} (
                    {lot.quantityKg} kg)
                  </div>
                  <StatusText status={lot.logisticsStatus} />
                </div>
                <div className="text-xs text-slate-600">
                  Recycler: {lot.recommendedRecycler} · Transporter: {lot.transporterName}
                  {lot.weighbridgeSlipRef && ` · Weighbridge Slip: ${lot.weighbridgeSlipRef}`}
                  {lot.receiptWeightKg && ` (${lot.receiptWeightKg} kg)`}
                </div>

                {lot.logisticsStatus === 'approved_for_dispatch' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-1 text-xs">
                    <input
                      value={inputs.transporter}
                      onChange={(e) =>
                        setLogisticsInputs({
                          ...logisticsInputs,
                          [lot.id]: { ...inputs, transporter: e.target.value },
                        })
                      }
                      placeholder="Transporter"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5"
                    />
                    <input
                      value={inputs.slip}
                      onChange={(e) =>
                        setLogisticsInputs({
                          ...logisticsInputs,
                          [lot.id]: { ...inputs, slip: e.target.value },
                        })
                      }
                      placeholder="Weighbridge Slip Ref"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                    <input
                      type="number"
                      value={inputs.weight}
                      onChange={(e) =>
                        setLogisticsInputs({
                          ...logisticsInputs,
                          [lot.id]: { ...inputs, weight: e.target.value },
                        })
                      }
                      placeholder="Receipt Weight (kg)"
                      className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await authFetch(`/api/waste/${lot.id}/logistics`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            transporterName: inputs.transporter,
                            weighbridgeSlipRef: inputs.slip,
                            receiptWeightKg: Number(inputs.weight),
                          }),
                        });
                        await onRefresh();
                      }}
                      className="rounded-md bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      Submit Receipt Proof
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // MODULE 13: WORKER SAFETY & NEAR-MISS MANAGEMENT
  if (activeTab === 'safety') {
    const handleSafetySubmit = async (e: FormEvent) => {
      e.preventDefault();
      setSafetyBusy(true);
      try {
        const res = await authFetch('/api/safety', {
          method: 'POST',
          body: JSON.stringify(safetyForm),
        });
        if (res.ok) {
          setSafetyForm({
            type: 'near_miss',
            locationZone: 'Furnace Bay 1',
            machineCode: 'HTF-02',
            description: '',
            immediateAction: '',
            correctiveMeasure: '',
            severity: 'medium',
          });
          await onRefresh();
        }
      } finally {
        setSafetyBusy(false);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            13. Safety Incidents & Near-Miss Log
          </h3>
          <div className="divide-y divide-slate-200">
            {data.safetyIncidents.map((inc) => (
              <div key={inc.id} className="py-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">
                    <span className="font-mono">{inc.incidentCode}</span> · {inc.locationZone} (
                    {inc.machineCode})
                  </div>
                  <StatusText status={inc.status} />
                </div>
                <p className="text-xs text-slate-700">{inc.description}</p>
                <div className="text-xs text-slate-500">
                  Immediate action: {inc.immediateAction} · Reported by {inc.reportedByName}
                </div>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSafetySubmit}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
        >
          <h4 className="text-base font-semibold text-slate-900">Report Near-Miss or Hazard</h4>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={safetyForm.type}
              onChange={(e) =>
                setSafetyForm({
                  ...safetyForm,
                  type: e.target.value as typeof safetyForm.type,
                })
              }
              className="rounded-md border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="near_miss">Near Miss</option>
              <option value="unsafe_condition">Unsafe Condition</option>
              <option value="ppe_alert">PPE Alert</option>
              <option value="minor_injury">Minor Injury</option>
            </select>
            <select
              value={safetyForm.severity}
              onChange={(e) =>
                setSafetyForm({
                  ...safetyForm,
                  severity: e.target.value as typeof safetyForm.severity,
                })
              }
              className="rounded-md border border-slate-300 px-3 py-2 bg-white"
            >
              <option value="low">Low Severity</option>
              <option value="medium">Medium Severity</option>
              <option value="high">High Severity</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Zone (e.g. Quench Bay)"
              value={safetyForm.locationZone}
              onChange={(e) => setSafetyForm({ ...safetyForm, locationZone: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2"
              required
            />
            <select
              value={safetyForm.machineCode}
              onChange={(e) => setSafetyForm({ ...safetyForm, machineCode: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-2 bg-white"
            >
              {data.machines.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.code}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            placeholder="Describe hazard or near-miss..."
            value={safetyForm.description}
            onChange={(e) => setSafetyForm({ ...safetyForm, description: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            placeholder="Immediate containment action taken"
            value={safetyForm.immediateAction}
            onChange={(e) => setSafetyForm({ ...safetyForm, immediateAction: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            placeholder="Permanent corrective action (queues for safety.close approval)"
            value={safetyForm.correctiveMeasure}
            onChange={(e) => setSafetyForm({ ...safetyForm, correctiveMeasure: e.target.value })}
            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={safetyBusy}
            className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            {safetyBusy ? 'Submitting...' : 'Submit Safety Report'}
          </button>
        </form>
      </div>
    );
  }

  // GOVERNANCE: AUDIT LOGS & ADMIN USER MANAGEMENT
  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(newUser),
    });
    if (res.ok) {
      setNewUser({
        name: '',
        email: '',
        role: 'approver',
        department: 'Quality Department',
        assignedMachineCodes: ['HTF-01', 'HTF-02'],
      });
      await onRefresh();
    }
  };

  return (
    <div className="space-y-6">
      {data.user.role === 'admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              Factory Personnel & RBAC Roles
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Name / Email</th>
                    <th className="py-2 pr-3 font-medium">Role</th>
                    <th className="py-2 pr-3 font-medium">Department</th>
                    <th className="py-2 font-medium">Scopes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900">{u.name}</div>
                        <div className="text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-2.5 pr-3 capitalize font-medium text-slate-800">
                        {u.role}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{u.department}</td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-500">
                        {u.permissions.slice(0, 3).join(', ')}
                        {u.permissions.length > 3 && ` +${u.permissions.length - 3}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <form
            onSubmit={handleCreateUser}
            className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs h-fit"
          >
            <h4 className="text-base font-semibold text-slate-900">Provision Team Member</h4>
            <input
              placeholder="Full Name"
              value={newUser.name}
              onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="email"
              placeholder="Email address"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newUser.role}
                onChange={(e) =>
                  setNewUser({
                    ...newUser,
                    role: e.target.value as 'worker' | 'approver' | 'admin',
                  })
                }
                className="rounded-md border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="worker">Worker</option>
                <option value="approver">Approver / Reviewer</option>
                <option value="admin">Administrator</option>
              </select>
              <input
                placeholder="Department"
                value={newUser.department}
                onChange={(e) => setNewUser({ ...newUser, department: e.target.value })}
                className="rounded-md border border-slate-300 px-3 py-2"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Add User & Assign Role
            </button>
          </form>
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          Immutable System & Approval Audit Trail
        </h3>
        {data.auditLogs.length === 0 ? (
          <div className="text-xs text-slate-500">
            Audit logs are restricted to Approver and Administrator roles.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Actor</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 pr-3 font-medium">Entity</th>
                  <th className="py-2 pr-3 font-medium">Transition</th>
                  <th className="py-2 font-medium">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{log.actorName}</div>
                      <div className="text-slate-500 capitalize">{log.actorRole}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-800">
                      {log.action}
                      {log.isOverride && ' (OVERRIDE)'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700">{log.entityCode}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600">
                      {log.previousState} → {log.newState}
                    </td>
                    <td className="py-2.5 text-slate-600">{log.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
