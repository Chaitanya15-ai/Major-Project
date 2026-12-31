import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Upload, Sparkles, Send } from 'lucide-react';
import type { WorkspaceData } from '../types.ts';
import { StatusText } from './StatusText.tsx';
import { authFetch } from '../lib/firebase.ts';

interface IntelligenceModulesProps {
  activeTab: string;
  data: WorkspaceData;
  onRefresh: () => Promise<void>;
}

export default function IntelligenceModules({
  activeTab,
  data,
  onRefresh,
}: IntelligenceModulesProps) {
  // Module 01: Quality Prediction
  const [selectedBatchId, setSelectedBatchId] = useState<number>(data.batches[0]?.id ?? 0);
  const [qForm, setQForm] = useState({
    partName: '20MnCr5 Helical Pinion',
    materialGrade: '20MnCr5',
    machineCode: data.machines[0]?.code ?? 'HTF-01',
    shift: 'Shift B',
    targetHardnessHrc: 60,
    furnaceTempC: 874,
    vibrationMmS: 1.5,
    soakMinutes: 150,
    quenchTempC: 65,
    weightKg: 520,
    powerKw: 114,
  });
  const [qBusy, setQBusy] = useState(false);
  const [qError, setQError] = useState<string | null>(null);
  const [aiExplain, setAiExplain] = useState<{
    summary: string;
    rootCauseDrivers: string[];
    recommendedHumanAction: string;
  } | null>(null);
  const [explainBusy, setExplainBusy] = useState(false);

  // Module 04: Furnace Reading
  const [rForm, setRForm] = useState({
    machineCode: data.machines[1]?.code ?? 'HTF-02',
    temperatureC: 942,
    vibrationMmS: 4.9,
    powerKw: 148,
    soakMinutes: 165,
    quenchTempC: 70,
    notes: '',
  });
  const [rBusy, setRBusy] = useState(false);
  const [rMsg, setRMsg] = useState<string | null>(null);

  // Module 05 & 06: Waste Vision & Recycler Matching
  const [wForm, setWForm] = useState({
    machineCode: 'QNK-01',
    quantityKg: 420,
    description: 'Black oily quench tank bottom sludge with fine metallic scale particles',
    imageDataUrl: '',
  });
  const [wBusy, setWBusy] = useState(false);
  const [wError, setWError] = useState<string | null>(null);
  const [wSuccess, setWSuccess] = useState<string | null>(null);

  // Module 07: Sustainability
  const [sEvidence, setSEvidence] = useState(
    'Verified MSEDCL meter readings & MPCB Form-10 recycler weighbridge receipts.',
  );
  const [sBusy, setSBusy] = useState(false);

  // Module 08: Industrial GenAI Assistant
  const [sopQuestion, setSopQuestion] = useState('');
  const [sopChat, setSopChat] = useState<
    Array<{ question: string; answer: string; citedDocs: string[]; recommendedAction: string }>
  >([]);
  const [sopBusy, setSopBusy] = useState(false);
  const [sopError, setSopError] = useState<string | null>(null);
  const [newSop, setNewSop] = useState({
    docCode: '',
    title: '',
    category: 'Heat Treatment Process',
    version: 'v1.0',
    content: '',
  });

  // MODULE 01: QUALITY PREDICTION & EXPLAINABILITY
  if (activeTab === 'quality') {
    const selectedBatch =
      data.batches.find((b) => b.id === selectedBatchId) ?? data.batches[0] ?? null;

    const handlePredictBatch = async (e: FormEvent) => {
      e.preventDefault();
      setQBusy(true);
      setQError(null);
      try {
        const res = await authFetch('/api/batches', {
          method: 'POST',
          body: JSON.stringify(qForm),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Prediction failed');
        setSelectedBatchId(body.batch.id);
        await onRefresh();
      } catch (err) {
        setQError(err instanceof Error ? err.message : 'Failed to predict batch');
      } finally {
        setQBusy(false);
      }
    };

    const handleGeminiExplain = async () => {
      if (!selectedBatch) return;
      setExplainBusy(true);
      setQError(null);
      try {
        const res = await authFetch('/api/ai/explain', {
          method: 'POST',
          body: JSON.stringify({
            topic: 'quality',
            payload: selectedBatch as unknown as Record<string, unknown>,
          }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'AI explanation failed');
        setAiExplain(body);
      } catch (err) {
        setQError(err instanceof Error ? err.message : 'AI explanation failed');
      } finally {
        setExplainBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Batch Table + SHAP Explainability */}
          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
              <h3 className="text-base font-semibold text-slate-900">
                01. Batch Quality Predictions & Risk Queue
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-3 font-medium">Batch</th>
                      <th className="py-2 pr-3 font-medium">Asset</th>
                      <th className="py-2 pr-3 font-medium text-right">Pred / Target HRC</th>
                      <th className="py-2 pr-3 font-medium text-right">Risk</th>
                      <th className="py-2 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.batches.map((b) => (
                      <tr
                        key={b.id}
                        onClick={() => {
                          setSelectedBatchId(b.id);
                          setAiExplain(null);
                        }}
                        className={`cursor-pointer transition-colors ${
                          selectedBatch?.id === b.id ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 pr-3">
                          <div className="font-mono text-xs font-semibold text-slate-900">
                            {b.batchCode}
                          </div>
                          <div className="text-xs text-slate-500">{b.partName}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-xs text-slate-700">
                          {b.machineCode}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums">
                          {b.predictedHardnessHrc} / {b.targetHardnessHrc}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono text-xs tabular-nums">
                          {b.qualityRiskScore}
                        </td>
                        <td className="py-2.5 text-right">
                          <StatusText status={b.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedBatch && (
              <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500 font-mono">
                      SHAP Feature Attribution · {selectedBatch.batchCode}
                    </div>
                    <h4 className="text-base font-semibold text-slate-900">
                      Why Risk Score is {selectedBatch.qualityRiskScore} (
                      {selectedBatch.qualityRiskLevel})
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={handleGeminiExplain}
                    disabled={explainBusy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{explainBusy ? 'Analyzing...' : 'Gemini Metallurgical Analysis'}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {selectedBatch.shapFactors.map((sf, idx) => {
                    const isPositiveRisk = sf.impact > 0;
                    const barPct = Math.min(100, Math.round(Math.abs(sf.impact) * 240));
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{sf.feature}</span>
                          <span
                            className={`font-mono tabular-nums ${
                              isPositiveRisk ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {isPositiveRisk ? '+' : ''}
                            {sf.impact.toFixed(2)} risk impact
                          </span>
                        </div>
                        <div className="h-2 w-full rounded bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded ${
                              isPositiveRisk ? 'bg-red-600' : 'bg-emerald-600'
                            }`}
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500">{sf.detail}</div>
                      </div>
                    );
                  })}
                </div>

                {aiExplain && (
                  <div className="rounded-md border border-blue-200 bg-blue-50/50 p-4 space-y-2 text-xs">
                    <div className="font-semibold text-blue-900">
                      Engineering Root-Cause Summary
                    </div>
                    <p className="text-slate-800">{aiExplain.summary}</p>
                    <ul className="list-disc pl-4 text-slate-700 space-y-0.5">
                      {aiExplain.rootCauseDrivers.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                    <div className="font-medium text-slate-900 pt-1">
                      Recommended Action: {aiExplain.recommendedHumanAction}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* New Batch Prediction Form */}
          <form
            onSubmit={handlePredictBatch}
            className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4 h-fit"
          >
            <h3 className="text-base font-semibold text-slate-900">
              Run New Batch Quality & Energy Prediction
            </h3>
            <p className="text-xs text-slate-500">
              High-risk batches automatically enter Quality Hold and trigger an Approval Request.
            </p>
            {qError && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {qError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="col-span-2">
                <label className="block text-slate-600 mb-1">Part Name</label>
                <input
                  value={qForm.partName}
                  onChange={(e) => setQForm({ ...qForm, partName: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Material Grade</label>
                <input
                  value={qForm.materialGrade}
                  onChange={(e) => setQForm({ ...qForm, materialGrade: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Machine</label>
                <select
                  value={qForm.machineCode}
                  onChange={(e) => setQForm({ ...qForm, machineCode: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {data.machines.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Target HRC</label>
                <input
                  type="number"
                  value={qForm.targetHardnessHrc}
                  onChange={(e) =>
                    setQForm({ ...qForm, targetHardnessHrc: Number(e.target.value) })
                  }
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Furnace Temp (°C)</label>
                <input
                  type="number"
                  value={qForm.furnaceTempC}
                  onChange={(e) => setQForm({ ...qForm, furnaceTempC: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Vibration (mm/s)</label>
                <input
                  type="number"
                  step="0.1"
                  value={qForm.vibrationMmS}
                  onChange={(e) => setQForm({ ...qForm, vibrationMmS: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Quench Temp (°C)</label>
                <input
                  type="number"
                  value={qForm.quenchTempC}
                  onChange={(e) => setQForm({ ...qForm, quenchTempC: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Soak (min)</label>
                <input
                  type="number"
                  value={qForm.soakMinutes}
                  onChange={(e) => setQForm({ ...qForm, soakMinutes: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Load Weight (kg)</label>
                <input
                  type="number"
                  value={qForm.weightKg}
                  onChange={(e) => setQForm({ ...qForm, weightKg: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={qBusy}
              className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {qBusy ? 'Computing Prediction & SHAP...' : 'Predict Quality & Save Batch'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // MODULE 02: ENERGY PREDICTION & ANALYSIS
  if (activeTab === 'energy') {
    const totalKwh = data.batches.reduce((s, b) => s + b.energyKwh, 0);
    const totalKg = data.batches.reduce((s, b) => s + b.weightKg, 0);
    const avgIntensity = totalKg > 0 ? (totalKwh / totalKg).toFixed(2) : '0.00';

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Tracked Batch Electricity</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {totalKwh.toFixed(0)} kWh
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Specific Energy Intensity</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
              {avgIntensity} kWh/kg
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Estimated Scope-2 Carbon</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
              {(totalKwh * 0.82).toFixed(0)} kgCO2e
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            02. Energy Intensity by Production Batch (Target &le; 0.90 kWh/kg)
          </h3>
          <div className="space-y-3">
            {data.batches.map((b) => {
              const pct = Math.min(100, Math.round((b.energyIntensityKwhPerKg / 1.5) * 100));
              const high = b.energyIntensityKwhPerKg > 0.95;
              return (
                <div key={b.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">
                      <span className="font-mono">{b.batchCode}</span> · {b.machineCode} ·{' '}
                      {b.partName} ({b.weightKg} kg)
                    </span>
                    <span
                      className={`font-mono tabular-nums font-medium ${
                        high ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {b.energyKwh} kWh · {b.energyIntensityKwhPerKg} kWh/kg
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded ${high ? 'bg-amber-600' : 'bg-blue-700'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // MODULE 03: PRODUCTION FORECASTING
  if (activeTab === 'forecast') {
    const maxVal = Math.max(...data.forecast.map((f) => f.upperBound), 2000);
    return (
      <div className="space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                03. Six-Month Heat-Treatment Demand Forecast
              </h3>
              <p className="text-xs text-slate-500">
                Time-series trend + seasonal projection with 93%–107% capacity confidence band
              </p>
            </div>
            <span className="font-mono text-xs text-blue-700">
              Peak Horizon: {Math.max(...data.forecast.map((f) => f.predictedUnits))} units/mo
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 640 220" className="w-full max-w-3xl h-56">
              {data.forecast.map((pt, idx) => {
                const barH = Math.round((pt.predictedUnits / maxVal) * 150);
                const x = 50 + idx * 96;
                const y = 180 - barH;
                return (
                  <g key={pt.month}>
                    <rect x={x} y={y} width={44} height={barH} rx={4} fill="#1d4ed8" />
                    <text
                      x={x + 22}
                      y={y - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#0f172a"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {pt.predictedUnits}
                    </text>
                    <text x={x + 22} y={202} textAnchor="middle" fontSize="12" fill="#475569">
                      {pt.month}
                    </text>
                  </g>
                );
              })}
              <line x1={30} y1={180} x2={610} y2={180} stroke="#cbd5e1" strokeWidth="1" />
            </svg>
          </div>
        </div>
      </div>
    );
  }

  // MODULE 04: FURNACE HEALTH MONITORING
  if (activeTab === 'furnace_health') {
    const handleReadingSubmit = async (e: FormEvent) => {
      e.preventDefault();
      setRBusy(true);
      setRMsg(null);
      try {
        const res = await authFetch('/api/readings', {
          method: 'POST',
          body: JSON.stringify(rForm),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Failed to save reading');
        setRMsg(
          body.createdOrder
            ? `Anomaly detected (Score ${body.scoring.anomalyScore}). Auto-created Maintenance Order ${body.createdOrder.orderCode} and alerted Admin.`
            : `Nominal reading logged for ${rForm.machineCode} (Health ${body.scoring.healthScore}%).`,
        );
        await onRefresh();
      } catch (err) {
        setRMsg(err instanceof Error ? err.message : 'Error logging reading');
      } finally {
        setRBusy(false);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">
              04. Live Furnace & Equipment Health Monitor
            </h3>
            <div className="divide-y divide-slate-200">
              {data.machines.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      <span className="font-mono">{m.code}</span> · {m.name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {m.currentTempC}°C (target {m.targetTempC}°C) · {m.vibrationMmS} mm/s · Health{' '}
                      <span className="font-mono">{m.healthScore}%</span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">{m.anomalyReason}</div>
                  </div>
                  <StatusText status={m.status} />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900">Recent Telemetry Logs</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Machine</th>
                    <th className="py-2 pr-3 font-medium text-right">Temp °C</th>
                    <th className="py-2 pr-3 font-medium text-right">Vib mm/s</th>
                    <th className="py-2 pr-3 font-medium text-right">Score</th>
                    <th className="py-2 font-medium">Operator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.readings.slice(0, 8).map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-mono font-medium">{r.machineCode}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {r.temperatureC}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {r.vibrationMmS}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">
                        {r.anomalyScore}
                      </td>
                      <td className="py-2 text-slate-600">{r.recordedByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleReadingSubmit}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4 h-fit"
        >
          <h3 className="text-base font-semibold text-slate-900">Log Furnace Telemetry</h3>
          <p className="text-xs text-slate-500">
            Abnormal temperature or vibration (&ge;3.5 mm/s) automatically creates a Maintenance
            Work Order.
          </p>
          {rMsg && (
            <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
              {rMsg}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <label className="block text-slate-600 mb-1">Assigned Machine</label>
              <select
                value={rForm.machineCode}
                onChange={(e) => setRForm({ ...rForm, machineCode: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                {data.machines.map((m) => (
                  <option key={m.code} value={m.code}>
                    {m.code} — {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Temp (°C)</label>
              <input
                type="number"
                value={rForm.temperatureC}
                onChange={(e) => setRForm({ ...rForm, temperatureC: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Vibration (mm/s)</label>
              <input
                type="number"
                step="0.1"
                value={rForm.vibrationMmS}
                onChange={(e) => setRForm({ ...rForm, vibrationMmS: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Power (kW)</label>
              <input
                type="number"
                value={rForm.powerKw}
                onChange={(e) => setRForm({ ...rForm, powerKw: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Soak (min)</label>
              <input
                type="number"
                value={rForm.soakMinutes}
                onChange={(e) => setRForm({ ...rForm, soakMinutes: Number(e.target.value) })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-slate-600 mb-1">Operator Observation</label>
              <textarea
                rows={2}
                value={rForm.notes}
                onChange={(e) => setRForm({ ...rForm, notes: e.target.value })}
                placeholder="e.g., Recirculation fan bearing hum noticed..."
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={rBusy}
            className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {rBusy ? 'Scoring & Saving...' : 'Submit Reading'}
          </button>
        </form>
      </div>
    );
  }

  // MODULES 05 & 06: WASTE VISION CLASSIFICATION & RECYCLER MATCHING
  if (activeTab === 'waste_vision') {
    const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setWForm((prev) => ({ ...prev, imageDataUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    };

    const handleClassify = async (e: FormEvent) => {
      e.preventDefault();
      setWBusy(true);
      setWError(null);
      setWSuccess(null);
      try {
        const res = await authFetch('/api/waste/classify', {
          method: 'POST',
          body: JSON.stringify(wForm),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || 'Classification failed');
        setWSuccess(
          `Classified as ${body.lot.wasteType} (${Math.round(
            body.lot.classificationConfidence * 100,
          )}%). Matched to ${body.lot.recommendedRecycler} at ₹${
            body.lot.quotedRateInrPerKg
          }/kg. Submitted for quote approval.`,
        );
        await onRefresh();
      } catch (err) {
        setWError(err instanceof Error ? err.message : 'Waste classification failed');
      } finally {
        setWBusy(false);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleClassify}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4 h-fit"
        >
          <h3 className="text-base font-semibold text-slate-900">
            05 & 06. Waste Vision & Recycler Matching
          </h3>
          <p className="text-xs text-slate-500">
            Upload a shop-floor waste photograph or description. Gemini classifies the waste stream,
            assigns MPCB hazard status, matches a recycler, and queues a quotation approval.
          </p>
          {wError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {wError}
            </div>
          )}
          {wSuccess && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
              {wSuccess}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">Waste Image (Optional)</label>
              <label className="flex items-center justify-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-4 cursor-pointer hover:bg-slate-100">
                <Upload className="h-4 w-4 text-slate-500" />
                <span className="text-slate-700">
                  {wForm.imageDataUrl ? 'Photo Attached (Click to Replace)' : 'Upload Waste Photo'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1">Source Machine</label>
                <select
                  value={wForm.machineCode}
                  onChange={(e) => setWForm({ ...wForm, machineCode: e.target.value })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {data.machines.map((m) => (
                    <option key={m.code} value={m.code}>
                      {m.code}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">Quantity (kg)</label>
                <input
                  type="number"
                  value={wForm.quantityKg}
                  onChange={(e) => setWForm({ ...wForm, quantityKg: Number(e.target.value) })}
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Visual Description / Operator Note</label>
              <textarea
                rows={3}
                value={wForm.description}
                onChange={(e) => setWForm({ ...wForm, description: e.target.value })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={wBusy}
            className="w-full rounded-md bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {wBusy ? 'Analyzing Waste & Matching Recycler...' : 'Classify Waste & Match Recycler'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            Classified Lots & Recommended Recyclers
          </h3>
          <div className="divide-y divide-slate-200">
            {data.wasteLots.map((lot) => (
              <div key={lot.id} className="py-3.5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">
                    <span className="font-mono">{lot.lotCode}</span> · {lot.wasteType} (
                    {lot.quantityKg} kg)
                  </div>
                  <StatusText status={lot.logisticsStatus} />
                </div>
                <div className="text-xs text-slate-600">
                  Confidence {Math.round(lot.classificationConfidence * 100)}% · {lot.hazardClass}
                </div>
                <div className="text-xs text-slate-700">
                  Recommended Recycler:{' '}
                  <span className="font-medium">{lot.recommendedRecycler}</span> · Quote ₹
                  {lot.quotedRateInrPerKg}/kg (Est. ₹
                  {Math.round(lot.quantityKg * lot.quotedRateInrPerKg).toLocaleString('en-IN')})
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // MODULE 07: SUSTAINABILITY ANALYTICS
  if (activeTab === 'sustainability') {
    return (
      <div className="space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-900">
            07. Sustainability, Scope-2 Emissions & Compliance Analytics
          </h3>
          <div className="divide-y divide-slate-200">
            {data.sustainabilityRecords.map((rec) => (
              <div key={rec.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-900">
                    Reporting Period: <span className="font-mono">{rec.periodLabel}</span>
                  </div>
                  <StatusText status={rec.approvalStatus} />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-md bg-slate-50 p-3">
                    <div className="text-slate-500">Total Energy</div>
                    <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {rec.totalEnergyKwh.toLocaleString()} kWh
                    </div>
                  </div>
                  <div className="rounded-md bg-slate-50 p-3">
                    <div className="text-slate-500">Scope-2 Emissions</div>
                    <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {rec.scope2EmissionsKgCo2e.toLocaleString()} kgCO2e
                    </div>
                  </div>
                  <div className="rounded-md bg-slate-50 p-3">
                    <div className="text-slate-500">Recovered / Generated</div>
                    <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {rec.wasteRecoveredKg} / {rec.wasteGeneratedKg} kg
                    </div>
                  </div>
                  <div className="rounded-md bg-slate-50 p-3">
                    <div className="text-slate-500">Recovery Rate</div>
                    <div className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      {rec.recoveryRatePct}%
                    </div>
                  </div>
                </div>
                <div className="text-xs text-slate-600">{rec.evidenceSummary}</div>
                {rec.approvalStatus !== 'approved' && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <input
                      value={sEvidence}
                      onChange={(e) => setSEvidence(e.target.value)}
                      className="flex-1 min-w-[240px] rounded-md border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={sBusy}
                      onClick={async () => {
                        setSBusy(true);
                        try {
                          await authFetch('/api/sustainability/submit', {
                            method: 'POST',
                            body: JSON.stringify({ recordId: rec.id, evidenceSummary: sEvidence }),
                          });
                          await onRefresh();
                        } finally {
                          setSBusy(false);
                        }
                      }}
                      className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      Submit for Compliance Approval
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // MODULE 08: INDUSTRIAL GENAI ASSISTANT (APPROVED SOPS)
  const handleAskSop = async (e: FormEvent) => {
    e.preventDefault();
    if (!sopQuestion.trim()) return;
    const q = sopQuestion.trim();
    setSopBusy(true);
    setSopError(null);
    try {
      const res = await authFetch('/api/ai/sop-chat', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Assistant failed');
      setSopChat((prev) => [{ question: q, ...body }, ...prev]);
      setSopQuestion('');
    } catch (err) {
      setSopError(err instanceof Error ? err.message : 'Assistant query failed');
    } finally {
      setSopBusy(false);
    }
  };

  const handlePublishSop = async (e: FormEvent) => {
    e.preventDefault();
    const res = await authFetch('/api/sops', {
      method: 'POST',
      body: JSON.stringify(newSop),
    });
    if (res.ok) {
      setNewSop({
        docCode: '',
        title: '',
        category: 'Heat Treatment Process',
        version: 'v1.0',
        content: '',
      });
      await onRefresh();
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="text-base font-semibold text-slate-900">
          08. Industrial GenAI Assistant (Approved SOPs & Live Plant Context)
        </h3>
        <form onSubmit={handleAskSop} className="flex gap-2">
          <input
            value={sopQuestion}
            onChange={(e) => setSopQuestion(e.target.value)}
            placeholder="Ask about furnace vibration limits, quench oil sludge MPCB rules, or LOTO..."
            className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sopBusy}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sopBusy ? 'Searching SOPs...' : 'Ask Assistant'}</span>
          </button>
        </form>

        {sopError && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {sopError}
          </div>
        )}

        <div className="space-y-4">
          {sopChat.length === 0 ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
              Try asking: "What should an operator do if HTF-02 blower vibration exceeds 3.5 mm/s?"
            </div>
          ) : (
            sopChat.map((entry, idx) => (
              <div key={idx} className="rounded-md border border-slate-200 p-4 space-y-2">
                <div className="text-xs font-semibold text-slate-900">Q: {entry.question}</div>
                <p className="text-sm text-slate-800">{entry.answer}</p>
                <div className="text-xs text-blue-800">
                  Cited SOPs: <span className="font-mono">{entry.citedDocs.join(', ')}</span>
                </div>
                <div className="text-xs text-slate-600">
                  Next step: {entry.recommendedAction}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="lg:col-span-5 space-y-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">Approved Factory Documents</h4>
          <div className="divide-y divide-slate-200">
            {data.sopDocuments.map((doc) => (
              <div key={doc.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-blue-700">
                    {doc.docCode} · {doc.version}
                  </span>
                  <span className="text-slate-500">{doc.category}</span>
                </div>
                <div className="text-sm font-medium text-slate-900">{doc.title}</div>
                <p className="text-xs text-slate-600 leading-relaxed">{doc.content}</p>
              </div>
            ))}
          </div>
        </div>

        {data.user.role === 'admin' && (
          <form
            onSubmit={handlePublishSop}
            className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 text-xs"
          >
            <h4 className="text-sm font-semibold text-slate-900">Publish SOP Version (Admin)</h4>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="SOP-HT-009"
                value={newSop.docCode}
                onChange={(e) => setNewSop({ ...newSop, docCode: e.target.value })}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                required
              />
              <input
                placeholder="v1.0"
                value={newSop.version}
                onChange={(e) => setNewSop({ ...newSop, version: e.target.value })}
                className="rounded-md border border-slate-300 px-2.5 py-1.5 font-mono"
                required
              />
            </div>
            <input
              placeholder="Document Title"
              value={newSop.title}
              onChange={(e) => setNewSop({ ...newSop, title: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
              required
            />
            <textarea
              rows={3}
              placeholder="Approved procedure rules..."
              value={newSop.content}
              onChange={(e) => setNewSop({ ...newSop, content: e.target.value })}
              className="w-full rounded-md border border-slate-300 px-2.5 py-1.5"
              required
            />
            <button
              type="submit"
              className="w-full rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Publish Approved SOP
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
