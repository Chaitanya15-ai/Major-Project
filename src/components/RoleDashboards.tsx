import { useState } from 'react';
import { QrCode, ArrowRight, Download } from 'lucide-react';
import type { WorkspaceData } from '../types.ts';
import { StatusText } from './StatusText.tsx';

interface RoleDashboardsProps {
  data: WorkspaceData;
  onNavigate: (tab: string) => void;
  onSubmitRepair: (orderId: number, findings: string, evidence: string) => Promise<void>;
}

export default function RoleDashboards({
  data,
  onNavigate,
  onSubmitRepair,
}: RoleDashboardsProps) {
  const { user } = data;
  const [qrInput, setQrInput] = useState('BCH-2026-402');
  const [repairFindings, setRepairFindings] = useState('');
  const [repairEvidence, setRepairEvidence] = useState('');
  const [repairBusy, setRepairBusy] = useState(false);

  const exportPlantReport = () => {
    const report = {
      exportedAt: new Date().toISOString(),
      plant: 'MIDC Heat-Treatment Facility',
      machines: data.machines,
      batches: data.batches,
      approvalsPending: data.approvalRequests.filter((a) => a.status === 'pending').length,
      sustainability: data.sustainabilityRecords,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `udyog-sarathi-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ROLE 1: WORKER DASHBOARD
  if (user.role === 'worker') {
    const assignedMachines = data.machines.filter(
      (m) =>
        user.assignedMachineCodes.length === 0 || user.assignedMachineCodes.includes(m.code),
    );
    const assignedOrders = data.maintenanceOrders.filter((o) => o.status !== 'closed');
    const qrBatch = data.batches.find(
      (b) => b.batchCode.toLowerCase() === qrInput.trim().toLowerCase(),
    );
    const qrWaste = data.wasteLots.find(
      (w) => w.lotCode.toLowerCase() === qrInput.trim().toLowerCase(),
    );

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Assigned Department</div>
            <div className="mt-1 text-base font-semibold text-slate-900">{user.department}</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Assigned Machines</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {assignedMachines.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Active Maintenance Tasks</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {assignedOrders.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Approved SOPs Available</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
              {data.sopDocuments.length}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Assigned Machines & Readings */}
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                Assigned Furnace & Quench Status
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('furnace_health')}
                className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
              >
                <span>Log Reading</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="divide-y divide-slate-200">
              {assignedMachines.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      <span className="font-mono">{m.code}</span> · {m.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      Temp {m.currentTempC}°C / {m.targetTempC}°C · Vib {m.vibrationMmS} mm/s ·{' '}
                      {m.powerKw} kW
                    </div>
                  </div>
                  <StatusText status={m.status} />
                </div>
              ))}
            </div>
          </div>

          {/* QR Scanner / Lot Lookup */}
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-blue-700" />
              <h3 className="text-base font-semibold text-slate-900">
                QR Batch & Waste-Lot Lookup
              </h3>
            </div>
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="Scan or enter BCH-2026-402 or WST-2026-018"
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
            />
            {qrBatch ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900">
                    {qrBatch.batchCode}
                  </span>
                  <StatusText status={qrBatch.status} />
                </div>
                <div className="text-slate-700">
                  {qrBatch.partName} ({qrBatch.materialGrade}) · Machine {qrBatch.machineCode}
                </div>
                <div className="text-slate-500">
                  Predicted {qrBatch.predictedHardnessHrc} HRC · Risk {qrBatch.qualityRiskScore}
                </div>
              </div>
            ) : qrWaste ? (
              <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-slate-900">{qrWaste.lotCode}</span>
                  <StatusText status={qrWaste.logisticsStatus} />
                </div>
                <div className="text-slate-700">
                  {qrWaste.wasteType} · {qrWaste.quantityKg} kg
                </div>
                <div className="text-slate-500">Recycler: {qrWaste.recommendedRecycler}</div>
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Enter a valid batch code (e.g. BCH-2026-401) or waste lot (WST-2026-018).
              </div>
            )}
          </div>
        </div>

        {/* Assigned Maintenance Work & Repair Evidence Submission */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Assigned Maintenance Tasks & Field Updates
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('safety')}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Report Safety Near-Miss
            </button>
          </div>

          {assignedOrders.length === 0 ? (
            <div className="text-sm text-slate-500">No open maintenance work orders.</div>
          ) : (
            <div className="space-y-4">
              {assignedOrders.slice(0, 2).map((order) => (
                <div
                  key={order.id}
                  className="rounded-md border border-slate-200 p-4 space-y-3 bg-slate-50/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">
                      <span className="font-mono">{order.orderCode}</span> · {order.machineCode} —{' '}
                      {order.issueSummary}
                    </div>
                    <StatusText status={order.status} />
                  </div>
                  <div className="text-xs text-slate-600">
                    Current findings: {order.workerFindings || 'Pending field inspection'}
                  </div>

                  {order.status !== 'pending_verification' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <input
                        type="text"
                        value={repairFindings}
                        onChange={(e) => setRepairFindings(e.target.value)}
                        placeholder="Inspection findings (e.g., replaced blower bearing)"
                        className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={repairEvidence}
                          onChange={(e) => setRepairEvidence(e.target.value)}
                          placeholder="Evidence ref (e.g., Vib 1.3 mm/s, Cert #CAL-102)"
                          className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          disabled={repairBusy || !repairFindings.trim() || !repairEvidence.trim()}
                          onClick={async () => {
                            setRepairBusy(true);
                            try {
                              await onSubmitRepair(order.id, repairFindings, repairEvidence);
                              setRepairFindings('');
                              setRepairEvidence('');
                            } finally {
                              setRepairBusy(false);
                            }
                          }}
                          className="rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          Submit for Verification
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ROLE 2: APPROVER / REVIEWER DASHBOARD
  if (user.role === 'approver') {
    const pending = data.approvalRequests.filter((r) => r.status === 'pending');
    const approved = data.approvalRequests.filter((r) => r.status === 'approved');
    const rejected = data.approvalRequests.filter((r) => r.status === 'rejected');

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">Pending Approvals</div>
            <div className="mt-1 font-mono text-3xl font-semibold text-blue-700 tabular-nums">
              {pending.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">Approved Decisions</div>
            <div className="mt-1 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">
              {approved.length}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <div className="text-xs text-slate-500">Rejected Decisions</div>
            <div className="mt-1 font-mono text-3xl font-semibold text-red-700 tabular-nums">
              {rejected.length}
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Pending Requests Requiring Review
              </h3>
              <p className="text-xs text-slate-500">
                Authorized scopes: {user.permissions.join(' · ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('approvals')}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
            >
              Open Full Approval Centre
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Request</th>
                  <th className="py-2.5 pr-4 font-medium">Module</th>
                  <th className="py-2.5 pr-4 font-medium">Authority</th>
                  <th className="py-2.5 pr-4 font-medium">Risk</th>
                  <th className="py-2.5 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {pending.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{item.title}</div>
                      <div className="text-xs text-slate-500">{item.evidenceSummary}</div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600 capitalize">
                      {item.module.replace('_', ' ')}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                      {item.requiredPermission}
                    </td>
                    <td className="py-3 pr-4 text-xs capitalize text-slate-700">{item.riskLevel}</td>
                    <td className="py-3 text-right">
                      <StatusText status={item.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ROLE 3: ADMINISTRATOR COMMAND DASHBOARD
  const highRiskBatches = data.batches.filter((b) => b.qualityRiskLevel === 'high').length;
  const pendingApprovals = data.approvalRequests.filter((a) => a.status === 'pending').length;
  const openMaintenance = data.maintenanceOrders.filter((m) => m.status !== 'closed').length;
  const openSafety = data.safetyIncidents.filter((s) => s.status !== 'closed').length;
  const totalEnergy = data.batches.reduce((acc, b) => acc + b.energyKwh, 0);
  const latestSustain = data.sustainabilityRecords[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Plant-Wide Operations & Intelligence Overview
          </h2>
          <p className="text-xs text-slate-500">
            Consolidated live telemetry across all 13 modules · MIDC Heat-Treatment Facility
          </p>
        </div>
        <button
          type="button"
          onClick={exportPlantReport}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export Plant Report</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Active Batches / High Risk</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {data.batches.length} <span className="text-sm text-red-700">/ {highRiskBatches}</span>
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Pending Approvals</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {pendingApprovals}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Open Maintenance / Safety</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {openMaintenance} / {openSafety}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Waste Recovery Rate</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {latestSustain ? `${latestSustain.recoveryRatePct}%` : '88.7%'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Machine Availability Matrix */}
        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Furnace Health & Machine Availability
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('twin')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Inspect 3D Twin
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3 font-medium">Asset</th>
                  <th className="py-2 pr-3 font-medium text-right">Temp °C</th>
                  <th className="py-2 pr-3 font-medium text-right">Vib mm/s</th>
                  <th className="py-2 pr-3 font-medium text-right">Health</th>
                  <th className="py-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.machines.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">
                        <span className="font-mono">{m.code}</span> · {m.name}
                      </div>
                      <div className="text-xs text-slate-500">{m.anomalyReason}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {m.currentTempC}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {m.vibrationMmS}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                      {m.healthScore}%
                    </td>
                    <td className="py-2.5 text-right">
                      <StatusText status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cross-Module System Notifications Feed */}
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              All-Module Governance Updates
            </h3>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {totalEnergy.toFixed(0)} kWh batch load
            </span>
          </div>
          <div className="divide-y divide-slate-200 max-h-72 overflow-y-auto">
            {data.notifications.slice(0, 6).map((n) => (
              <div key={n.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                  <StatusText status={n.severity === 'critical' ? 'critical' : n.severity === 'warning' ? 'warning' : 'operational'} />
                </div>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
