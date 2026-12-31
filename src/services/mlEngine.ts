import type { ScheduleSlot, ShapFactor } from '../db/schema.ts';

export function predictBatchQualityAndEnergy(input: {
  materialGrade: string;
  targetHardnessHrc: number;
  furnaceTempC: number;
  targetTempC: number;
  vibrationMmS: number;
  soakMinutes: number;
  quenchTempC: number;
  weightKg: number;
  powerKw: number;
}) {
  const tempDelta = input.furnaceTempC - input.targetTempC;
  const absTempDelta = Math.abs(tempDelta);
  const quenchDelta = Math.max(0, input.quenchTempC - 68);
  const vibExcess = Math.max(0, input.vibrationMmS - 2.5);

  const hardnessShift =
    -0.08 * absTempDelta - 0.35 * vibExcess - 0.14 * quenchDelta + (input.soakMinutes >= 120 ? 0.2 : -0.8);
  const predictedHardnessHrc = Number(
    Math.max(30, Math.min(66, input.targetHardnessHrc + hardnessShift)).toFixed(1),
  );

  const rawRisk = Math.min(
    0.97,
    Math.max(0.05, 0.08 + absTempDelta * 0.015 + vibExcess * 0.11 + quenchDelta * 0.03 + (input.soakMinutes < 90 ? 0.18 : 0)),
  );
  const qualityRiskScore = Number(rawRisk.toFixed(2));
  const qualityRiskLevel = qualityRiskScore >= 0.65 ? 'high' : qualityRiskScore >= 0.35 ? 'medium' : 'low';

  const shapFactors: ShapFactor[] = [
    {
      feature: `Furnace Temp Deviation (${tempDelta >= 0 ? '+' : ''}${tempDelta.toFixed(0)}°C)`,
      impact: Number((absTempDelta * 0.012).toFixed(2)) * (absTempDelta > 8 ? 1 : -1),
      detail: absTempDelta > 8 ? 'Increases austenitizing grain variance' : 'Tight thermal band improves case uniformity',
    },
    {
      feature: `Blower Vibration (${input.vibrationMmS.toFixed(1)} mm/s)`,
      impact: Number((vibExcess > 0 ? vibExcess * 0.095 : -0.09).toFixed(2)),
      detail: vibExcess > 0 ? 'Degrades endothermic atmosphere circulation' : 'Uniform gas flow across charge basket',
    },
    {
      feature: `Quench Bath Temp (${input.quenchTempC.toFixed(0)}°C)`,
      impact: Number((quenchDelta > 0 ? quenchDelta * 0.028 : -0.07).toFixed(2)),
      detail: quenchDelta > 0 ? 'Slows martensite cooling velocity' : 'Optimal quench heat-extraction rate',
    },
  ];

  const durationHours = Math.max(0.5, input.soakMinutes / 60 + 1.2);
  const energyKwh = Number((input.powerKw * durationHours).toFixed(1));
  const energyIntensityKwhPerKg = Number((energyKwh / Math.max(1, input.weightKg)).toFixed(2));
  const scope2KgCo2e = Number((energyKwh * 0.82).toFixed(1));

  return {
    predictedHardnessHrc,
    qualityRiskScore,
    qualityRiskLevel,
    shapFactors,
    energyKwh,
    energyIntensityKwhPerKg,
    scope2KgCo2e,
  };
}

export function scoreFurnaceReading(input: {
  temperatureC: number;
  targetTempC: number;
  vibrationMmS: number;
  powerKw: number;
}) {
  const tempDiff = Math.abs(input.temperatureC - input.targetTempC);
  const score = Math.min(
    0.99,
    Number(
      (
        tempDiff / 60 * 0.45 +
        Math.max(0, input.vibrationMmS - 1.8) / 4.5 * 0.45 +
        Math.max(0, input.powerKw - 130) / 80 * 0.1
      ).toFixed(2),
    ),
  );
  const anomalyFlag = score >= 0.55 || input.vibrationMmS >= 3.5 || tempDiff >= 20;
  const healthScore = Math.max(25, Math.min(99, Math.round(100 - score * 52)));
  const status = score >= 0.75 ? 'critical' : anomalyFlag ? 'warning' : 'operational';

  const reasons: string[] = [];
  if (tempDiff >= 15) reasons.push(`Thermal deviation ${tempDiff.toFixed(0)}°C from setpoint`);
  if (input.vibrationMmS >= 3.5) reasons.push(`High vibration ${input.vibrationMmS.toFixed(1)} mm/s`);
  if (input.powerKw > 135) reasons.push(`Elevated power draw ${input.powerKw.toFixed(0)} kW`);
  const anomalyReason = reasons.length > 0 ? reasons.join(' · ') : 'Nominal thermal & mechanical signature';

  return { anomalyScore: score, anomalyFlag, healthScore, status, anomalyReason };
}

export function matchRecyclerForWaste(wasteType: string, quantityKg: number) {
  const normalized = wasteType.toLowerCase();
  if (normalized.includes('oil') || normalized.includes('sludge')) {
    return {
      hazardClass: 'Hazardous Schedule-I (MPCB Cat 5.2)',
      recommendedRecycler: 'Sahyadri Eco-Refiners Pvt Ltd (Chakan MIDC)',
      quotedRateInrPerKg: 32,
      recoveryRoute: 'Vacuum distillation & base-oil re-refining (91% oil recovery)',
      estimatedValueInr: Math.round(quantityKg * 32),
    };
  }
  if (normalized.includes('scale') || normalized.includes('swarf') || normalized.includes('scrap') || normalized.includes('dust')) {
    return {
      hazardClass: 'Non-Hazardous High-Fe Recyclable',
      recommendedRecycler: 'Bharat Ferro-Recovery Works (Bhosari MIDC)',
      quotedRateInrPerKg: 26,
      recoveryRoute: 'Briquetting & induction remelting feedstock',
      estimatedValueInr: Math.round(quantityKg * 26),
    };
  }
  if (normalized.includes('refractory') || normalized.includes('brick')) {
    return {
      hazardClass: 'Non-Hazardous Inert Ceramic',
      recommendedRecycler: 'Deccan Refractory Crushing & Aggregate Co.',
      quotedRateInrPerKg: 14,
      recoveryRoute: 'Alumina grog crushing for castable refractory reuse',
      estimatedValueInr: Math.round(quantityKg * 14),
    };
  }
  return {
    hazardClass: 'Industrial Solid Waste (MPCB Audit Required)',
    recommendedRecycler: 'Maharashtra Enviro-Recovery Consortium (Ranjangaon MIDC)',
    quotedRateInrPerKg: 18,
    recoveryRoute: 'Co-processing & material segregation',
    estimatedValueInr: Math.round(quantityKg * 18),
  };
}

export function generateOptimizedSchedule(input: {
  shiftName: string;
  horizonDate: string;
  forecastDemandUnits: number;
  availableMachines: { code: string; status: string }[];
}): {
  optimizedUtilizationPct: number;
  constraintsSummary: string;
  slots: ScheduleSlot[];
} {
  const usable = input.availableMachines.filter((m) => m.status !== 'critical' && m.status !== 'maintenance');
  const warningMachines = input.availableMachines.filter((m) => m.status === 'warning').map((m) => m.code);
  const pool = usable.length > 0 ? usable : input.availableMachines;

  const sampleParts = [
    '20MnCr5 Crown Gear Lot',
    '42CrMo4 Forged Spindle',
    'EN353 Pinion Run',
    'SAE8620 Differential Ring',
  ];

  const slots: ScheduleSlot[] = pool.slice(0, 4).map((m, idx) => ({
    batchCode: `BCH-${new Date().getFullYear()}-${510 + idx}`,
    machineCode: m.code,
    partName: sampleParts[idx % sampleParts.length],
    startHour: m.status === 'warning' ? 16 : 14 + idx,
    durationHours: m.status === 'warning' ? 2.5 : 3.5,
    priority: idx === 0 ? 'high' : 'normal',
  }));

  const utilization = Number(Math.min(94, 68 + pool.length * 4.5).toFixed(1));
  const constraintsSummary =
    warningMachines.length > 0
      ? `Constrained ${warningMachines.join(', ')} to derated window; prioritized healthy furnaces and off-peak tariff hours.`
      : 'All active bay machines cleared; balanced thermal soak windows and peak-tariff avoidance.';

  return {
    optimizedUtilizationPct: utilization,
    constraintsSummary,
    slots,
  };
}

export function computeDemandForecast(baseUnits: number) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  return months.map((month, i) => {
    const seasonal = Math.round(Math.sin((i + 1) * 0.9) * 85);
    const trend = i * 48;
    const predicted = Math.max(800, baseUnits + trend + seasonal);
    return {
      month,
      predictedUnits: predicted,
      lowerBound: Math.round(predicted * 0.93),
      upperBound: Math.round(predicted * 1.07),
    };
  });
}
