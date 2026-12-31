import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  approvalRequests,
  auditLogs,
  batches,
  capaCases,
  furnaceReadings,
  machines,
  maintenanceOrders,
  notifications,
  productionSchedules,
  safetyIncidents,
  sopDocuments,
  sustainabilityRecords,
  users,
  wasteLots,
} from './schema.ts';
import { ROLE_DEFAULT_PERMISSIONS } from './users.ts';

let seedPromise: Promise<void> | null = null;

export async function ensurePlantSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  const [{ total }] = await db.select({ total: count() }).from(machines);
  if (Number(total) > 0) return;

  // 1. Directory personnel records (seeded inactive-login directory entries for assignment)
  await db.insert(users).values([
    {
      uid: 'dir-worker-01',
      email: 'rajesh.kulkarni@midc-forge.in',
      name: 'Rajesh Kulkarni',
      role: 'worker',
      department: 'Heat Treatment Bay 1',
      assignedMachineCodes: ['HTF-01', 'HTF-02', 'QNK-01'],
      permissions: ROLE_DEFAULT_PERMISSIONS.worker,
      isPlantOwner: false,
      active: true,
    },
    {
      uid: 'dir-approver-01',
      email: 'priya.deshmukh@midc-forge.in',
      name: 'Priya Deshmukh',
      role: 'approver',
      department: 'Quality & Maintenance Review',
      assignedMachineCodes: ['HTF-01', 'HTF-02', 'QNK-01', 'TMP-01', 'SBL-01'],
      permissions: ROLE_DEFAULT_PERMISSIONS.approver,
      isPlantOwner: false,
      active: true,
    },
    {
      uid: 'dir-worker-02',
      email: 'suresh.patil@midc-forge.in',
      name: 'Suresh Patil',
      role: 'worker',
      department: 'Finishing & Shot Blast',
      assignedMachineCodes: ['TMP-01', 'SBL-01'],
      permissions: ROLE_DEFAULT_PERMISSIONS.worker,
      isPlantOwner: false,
      active: true,
    },
  ]);

  // 2. Machines (Digital Twin floor layout)
  const insertedMachines = await db
    .insert(machines)
    .values([
      {
        code: 'HTF-01',
        name: 'Sealed Quench Furnace 1',
        type: 'furnace',
        department: 'Heat Treatment Bay 1',
        status: 'operational',
        targetTempC: 870,
        currentTempC: 868,
        vibrationMmS: 1.4,
        powerKw: 112,
        healthScore: 95,
        anomalyReason: 'Nominal carburizing cycle',
        posX: -8,
        posZ: -4,
      },
      {
        code: 'HTF-02',
        name: 'Continuous Carburizer 2',
        type: 'furnace',
        department: 'Heat Treatment Bay 1',
        status: 'warning',
        targetTempC: 910,
        currentTempC: 938,
        vibrationMmS: 4.8,
        powerKw: 146,
        healthScore: 68,
        anomalyReason: 'Blower bearing vibration 4.8 mm/s & +28°C thermal drift',
        posX: 0,
        posZ: -4,
      },
      {
        code: 'QNK-01',
        name: 'Polymer Quench Tank 1',
        type: 'quench',
        department: 'Heat Treatment Bay 1',
        status: 'operational',
        targetTempC: 65,
        currentTempC: 64,
        vibrationMmS: 1.1,
        powerKw: 34,
        healthScore: 92,
        anomalyReason: 'Agitation & oil cooling stable',
        posX: 8,
        posZ: -4,
      },
      {
        code: 'TMP-01',
        name: 'Pit Tempering Furnace 1',
        type: 'tempering',
        department: 'Post-Heat Bay 2',
        status: 'operational',
        targetTempC: 210,
        currentTempC: 209,
        vibrationMmS: 0.9,
        powerKw: 58,
        healthScore: 97,
        anomalyReason: 'Uniform convective soak',
        posX: -4,
        posZ: 5,
      },
      {
        code: 'SBL-01',
        name: 'Tumblast Shot-Blaster 1',
        type: 'shot_blast',
        department: 'Finishing & Shot Blast',
        status: 'operational',
        targetTempC: 42,
        currentTempC: 44,
        vibrationMmS: 2.3,
        powerKw: 48,
        healthScore: 89,
        anomalyReason: 'Impeller blades within wear tolerance',
        posX: 5,
        posZ: 5,
      },
    ])
    .returning();

  const htf01 = insertedMachines.find((m) => m.code === 'HTF-01')!;
  const htf02 = insertedMachines.find((m) => m.code === 'HTF-02')!;
  const tmp01 = insertedMachines.find((m) => m.code === 'TMP-01')!;

  // 3. Furnace Readings
  await db.insert(furnaceReadings).values([
    {
      machineId: htf01.id,
      machineCode: 'HTF-01',
      temperatureC: 868,
      vibrationMmS: 1.4,
      powerKw: 112,
      soakMinutes: 145,
      quenchTempC: 64,
      anomalyFlag: false,
      anomalyScore: 0.12,
      notes: 'Endothermic gas flow balanced at 1.05% carbon potential',
      recordedByUid: 'dir-worker-01',
      recordedByName: 'Rajesh Kulkarni',
    },
    {
      machineId: htf02.id,
      machineCode: 'HTF-02',
      temperatureC: 938,
      vibrationMmS: 4.8,
      powerKw: 146,
      soakMinutes: 180,
      quenchTempC: 71,
      anomalyFlag: true,
      anomalyScore: 0.84,
      notes: 'Detected humming resonance on recirculation fan and zone-2 overshoot',
      recordedByUid: 'dir-worker-01',
      recordedByName: 'Rajesh Kulkarni',
    },
    {
      machineId: tmp01.id,
      machineCode: 'TMP-01',
      temperatureC: 209,
      vibrationMmS: 0.9,
      powerKw: 58,
      soakMinutes: 120,
      quenchTempC: 38,
      anomalyFlag: false,
      anomalyScore: 0.08,
      notes: 'Shift A tempering batch nominal',
      recordedByUid: 'dir-worker-02',
      recordedByName: 'Suresh Patil',
    },
  ]);

  // 4. Production Batches (Quality SHAP + Energy Intensity)
  const insertedBatches = await db
    .insert(batches)
    .values([
      {
        batchCode: 'BCH-2026-401',
        partName: '20MnCr5 Transmission Crown Gear',
        materialGrade: '20MnCr5',
        machineCode: 'HTF-01',
        shift: 'Shift A',
        targetHardnessHrc: 60,
        predictedHardnessHrc: 59.8,
        qualityRiskScore: 0.14,
        qualityRiskLevel: 'low',
        shapFactors: [
          { feature: 'Soak Temp Stability (±2°C)', impact: -0.18, detail: 'Reduced crack & soft-spot risk' },
          { feature: 'Quench Oil Agitation', impact: -0.12, detail: 'Uniform martensitic transformation' },
          { feature: 'Carbon Potential (1.05%)', impact: +0.04, detail: 'Slight retained austenite tendency' },
        ],
        energyKwh: 492,
        energyIntensityKwhPerKg: 0.82,
        weightKg: 600,
        status: 'released',
        assignedWorkerName: 'Rajesh Kulkarni',
        scheduledStart: '06:00',
        scheduledEnd: '10:30',
      },
      {
        batchCode: 'BCH-2026-402',
        partName: 'EN353 Pinion Shaft',
        materialGrade: 'EN353',
        machineCode: 'HTF-02',
        shift: 'Shift A',
        targetHardnessHrc: 58,
        predictedHardnessHrc: 55.4,
        qualityRiskScore: 0.78,
        qualityRiskLevel: 'high',
        shapFactors: [
          { feature: 'Zone-2 Over-Temp (+28°C)', impact: +0.34, detail: 'Coarse grain growth risk in case depth' },
          { feature: 'Blower Vibration (4.8 mm/s)', impact: +0.22, detail: 'Uneven gas circulation across basket' },
          { feature: 'Quench Tank Temp (71°C)', impact: +0.11, detail: 'Slower cooling rate near vapor blanket' },
        ],
        energyKwh: 688,
        energyIntensityKwhPerKg: 1.19,
        weightKg: 580,
        status: 'hold',
        assignedWorkerName: 'Rajesh Kulkarni',
        scheduledStart: '07:00',
        scheduledEnd: '12:00',
      },
      {
        batchCode: 'BCH-2026-403',
        partName: '42CrMo4 Forged Axle Spindle',
        materialGrade: '42CrMo4',
        machineCode: 'TMP-01',
        shift: 'Shift B',
        targetHardnessHrc: 44,
        predictedHardnessHrc: 44.1,
        qualityRiskScore: 0.19,
        qualityRiskLevel: 'low',
        shapFactors: [
          { feature: 'Temper Soak Uniformity', impact: -0.15, detail: 'Consistent core toughness achieved' },
          { feature: 'Load Mass (450 kg)', impact: +0.05, detail: 'Moderate thermal mass lag' },
        ],
        energyKwh: 310,
        energyIntensityKwhPerKg: 0.69,
        weightKg: 450,
        status: 'in_progress',
        assignedWorkerName: 'Suresh Patil',
        scheduledStart: '14:00',
        scheduledEnd: '17:30',
      },
    ])
    .returning();

  const holdBatch = insertedBatches.find((b) => b.batchCode === 'BCH-2026-402')!;

  // 5. Production Schedule
  const [seedSchedule] = await db
    .insert(productionSchedules)
    .values({
      scheduleCode: 'SCH-2026-118',
      shiftName: 'Shift B — Evening Heat-Treat Run',
      horizonDate: '2026-12-18',
      forecastDemandUnits: 1420,
      optimizedUtilizationPct: 84.5,
      constraintsSummary: 'HTF-02 capped at 60% load pending recirculation fan check; peak tariff window avoided (18:00–21:00).',
      slots: [
        { batchCode: 'BCH-2026-404', machineCode: 'HTF-01', partName: '20MnCr5 Ring Gear', startHour: 14, durationHours: 4, priority: 'high' },
        { batchCode: 'BCH-2026-405', machineCode: 'TMP-01', partName: '42CrMo4 Axle Spindle', startHour: 14, durationHours: 3.5, priority: 'medium' },
        { batchCode: 'BCH-2026-406', machineCode: 'QNK-01', partName: 'Quench Cycle Pool', startHour: 18, durationHours: 2, priority: 'high' },
        { batchCode: 'BCH-2026-407', machineCode: 'SBL-01', partName: 'Descaling Lot 401', startHour: 15, durationHours: 2.5, priority: 'normal' },
      ],
      approvalStatus: 'pending',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Production Planning Engine',
    })
    .returning();

  // 6. Maintenance Orders
  const [seedMaint] = await db
    .insert(maintenanceOrders)
    .values({
      orderCode: 'MNT-2026-041',
      machineCode: 'HTF-02',
      sourceAlert: 'Furnace Health Anomaly (Score 0.84)',
      issueSummary: 'Recirculation blower shaft vibration (4.8 mm/s) & zone-2 thermocouple drift (+28°C)',
      priority: 'critical',
      status: 'pending_verification',
      assignedToName: 'Rajesh Kulkarni',
      workerFindings: 'Bearing housing play measured 0.18 mm; replaced worn pillow-block bearing and recalibrated K-type thermocouple.',
      repairEvidence: 'Post-repair vibration dropped to 1.3 mm/s; calibration certificate #CAL-9921 attached.',
      createdByUid: 'dir-worker-01',
    })
    .returning();

  // 7. CAPA Cases
  const [seedCapa] = await db
    .insert(capaCases)
    .values({
      capaCode: 'CAPA-2026-024',
      ncrRef: 'NCR-024',
      batchCode: 'BCH-2026-402',
      title: 'Case depth & core hardness variance on EN353 Pinion Shaft',
      rootCause: 'HTF-02 zone-2 recirculation fan degradation caused 28°C temperature stratification and non-uniform carbon potential.',
      correctiveAction: 'Hold BCH-2026-402 for 100% Rockwell HRC audit; re-temper affected sub-lot and repair HTF-02 fan bearing.',
      preventiveAction: 'Enforce automated pre-batch vibration interlock (>3.5 mm/s blocks cycle start) and 15-day thermocouple check.',
      evidenceNotes: 'Metallurgical micrograph & 12-point hardness traverse log uploaded.',
      status: 'in_review',
      ownerName: 'Rajesh Kulkarni',
      createdByUid: 'dir-worker-01',
    })
    .returning();

  // 8. Waste Lots
  const insertedWaste = await db
    .insert(wasteLots)
    .values([
      {
        lotCode: 'WST-2026-018',
        wasteType: 'Spent Quench Oil & Tank Sludge',
        classificationConfidence: 0.94,
        hazardClass: 'Hazardous Schedule-I (MPCB Category 5.2)',
        quantityKg: 640,
        machineCode: 'QNK-01',
        imageDataUrl: '',
        aiVisionNotes: 'Dark emulsified hydrocarbon sludge with oxidized iron scale fines; suitable for re-refining.',
        recommendedRecycler: 'Sahyadri Eco-Refiners Pvt Ltd (Chakan MIDC)',
        quotedRateInrPerKg: 32,
        logisticsStatus: 'quote_pending',
        transporterName: 'MIDC HazMat Express',
        weighbridgeSlipRef: '',
        submittedByUid: 'dir-worker-01',
      },
      {
        lotCode: 'WST-2026-019',
        wasteType: 'Ferrous Shot-Blast Mill Scale',
        classificationConfidence: 0.97,
        hazardClass: 'Non-Hazardous High-Fe Recyclable',
        quantityKg: 1180,
        machineCode: 'SBL-01',
        imageDataUrl: '',
        aiVisionNotes: 'Dry iron-oxide mill scale with >68% Fe content; ideal for induction foundry briquetting.',
        recommendedRecycler: 'Bharat Ferro-Recovery Works (Bhosari MIDC)',
        quotedRateInrPerKg: 24,
        logisticsStatus: 'in_transit',
        transporterName: 'MIDC EcoHaul Logistics',
        weighbridgeSlipRef: 'WB-44810',
        receiptWeightKg: 1176,
        submittedByUid: 'dir-worker-02',
      },
    ])
    .returning();

  const waste18 = insertedWaste.find((w) => w.lotCode === 'WST-2026-018')!;

  // 9. Safety Incidents
  const [seedSafety] = await db
    .insert(safetyIncidents)
    .values({
      incidentCode: 'SAF-2026-012',
      type: 'near_miss',
      locationZone: 'Quench Bay Aisle 2',
      machineCode: 'QNK-01',
      description: 'Minor quench oil mist slick near basket transfer rail during tray extraction.',
      immediateAction: 'Cordoned aisle, applied absorbent granules, cleaned floor tray.',
      correctiveMeasure: 'Installed secondary drip lip guard and verified exhaust hood suction pressure.',
      severity: 'medium',
      status: 'pending_closure',
      reportedByUid: 'dir-worker-01',
      reportedByName: 'Rajesh Kulkarni',
    })
    .returning();

  // 10. Sustainability Records
  await db.insert(sustainabilityRecords).values([
    {
      periodLabel: '2026-11',
      totalEnergyKwh: 148200,
      scope2EmissionsKgCo2e: 121524,
      wasteGeneratedKg: 8450,
      wasteRecoveredKg: 7690,
      recoveryRatePct: 91.0,
      complianceStatus: 'compliant',
      evidenceSummary: 'MSEDCL utility bill + MPCB Form-10 manifests reconciled and approved.',
      approvalStatus: 'approved',
    },
    {
      periodLabel: '2026-12 (MTD)',
      totalEnergyKwh: 92400,
      scope2EmissionsKgCo2e: 75768,
      wasteGeneratedKg: 5120,
      wasteRecoveredKg: 4540,
      recoveryRatePct: 88.7,
      complianceStatus: 'review_pending',
      evidenceSummary: 'Mid-month meter telemetry & recycler weighbridge receipts queued for verification.',
      approvalStatus: 'pending',
    },
  ]);

  // 11. Approved SOP Documents (Knowledge Base for Module 08 GenAI Assistant)
  await db.insert(sopDocuments).values([
    {
      docCode: 'SOP-HT-001',
      title: 'Sealed Quench & Continuous Carburizing Furnace Operation',
      category: 'Heat Treatment Process',
      version: 'v3.2',
      approvedBy: 'Priya Deshmukh (QA Lead)',
      content:
        '1. Maintain austenitizing & carburizing zone temperatures within ±5°C of target (870°C for 20MnCr5, 910°C for EN353). 2. Carbon potential must stay between 0.95% and 1.10%. 3. If recirculation fan vibration exceeds 3.5 mm/s or zone deviation exceeds ±15°C, immediately place the active batch on Quality Hold and raise a Maintenance Work Order. 4. Quench polymer/oil bath temperature must remain between 55°C and 68°C.',
    },
    {
      docCode: 'SOP-WST-004',
      title: 'Quench Oil Sludge & Mill Scale Waste Handling (MPCB Compliance)',
      category: 'Environmental & Waste',
      version: 'v2.0',
      approvedBy: 'Vikram Joshi (Plant Director)',
      content:
        '1. Spent quench oil sludge (MPCB Schedule-I Cat 5.2) must be stored in sealed 200L HDPE-lined steel drums on secondary containment pallets. 2. Every waste lot must be photographed, classified, and matched to an MPCB-authorized recycler. 3. Dispatch requires Approver authorization of the recycler quotation and Form-10 manifest verification with weighbridge slip weight within ±1.5% tolerance.',
    },
    {
      docCode: 'SOP-SAF-007',
      title: 'Furnace LOTO, Hot-Zone PPE & Near-Miss Closure Protocol',
      category: 'Worker Safety',
      version: 'v4.1',
      approvedBy: 'Safety & Compliance Committee',
      content:
        '1. Aluminized heat-resistant gloves, face shields, and FR aprons are mandatory within 3 meters of open furnace doors or quench elevators. 2. Any oil spill, smoke leak, or hoist slip must be logged immediately in Worker Safety & Near-Miss Management. 3. Before any blower or thermocouple repair on HTF-01/02, dual electrical & gas Lockout-Tagout (LOTO) must be verified. 4. Incidents require physical corrective action evidence before Approver closure.',
    },
  ]);

  // 12. Unified Approval Centre Requests
  await db.insert(approvalRequests).values([
    {
      requestCode: 'APR-2026-101',
      module: 'production',
      requiredPermission: 'schedule.approve',
      entityType: 'production_schedule',
      entityId: seedSchedule.id,
      entityCode: seedSchedule.scheduleCode,
      title: 'Production Schedule – Shift B (SCH-2026-118)',
      summary: 'Shift B allocation across HTF-01, TMP-01, QNK-01, and SBL-01 with 84.5% utilization.',
      riskLevel: 'medium',
      aiRecommendation: 'Approve with HTF-02 excluded until MNT-2026-041 verification completes.',
      evidenceSummary: 'Demand forecast: 1,420 units; off-peak tariff compliance verified.',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Production Planning Engine',
      status: 'pending',
    },
    {
      requestCode: 'APR-2026-102',
      module: 'capa',
      requiredPermission: 'capa.verify',
      entityType: 'capa_case',
      entityId: seedCapa.id,
      entityCode: seedCapa.capaCode,
      title: 'CAPA Closure – NCR-024 (BCH-2026-402)',
      summary: 'Corrective & preventive plan for EN353 Pinion Shaft hardness variance on HTF-02.',
      riskLevel: 'high',
      aiRecommendation: 'Verify 12-point hardness traverse log and vibration interlock proof before closing.',
      evidenceSummary: 'Metallurgical micrograph & 100% Rockwell audit attached.',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Rajesh Kulkarni',
      status: 'pending',
    },
    {
      requestCode: 'APR-2026-103',
      module: 'waste_quote',
      requiredPermission: 'waste.quote.approve',
      entityType: 'waste_lot',
      entityId: waste18.id,
      entityCode: waste18.lotCode,
      title: 'Recycler Quotation – WST-2026-018 (640 kg Quench Sludge)',
      summary: 'Matched to Sahyadri Eco-Refiners Pvt Ltd at ₹32/kg (₹20,480 recovery value).',
      riskLevel: 'medium',
      aiRecommendation: 'Approve recycler selection; MPCB Cat 5.2 consent valid through 2027.',
      evidenceSummary: 'CV confidence 94%; containment drum inspection passed.',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Rajesh Kulkarni',
      status: 'pending',
    },
    {
      requestCode: 'APR-2026-104',
      module: 'maintenance',
      requiredPermission: 'maintenance.verify',
      entityType: 'maintenance_order',
      entityId: seedMaint.id,
      entityCode: seedMaint.orderCode,
      title: 'Repair Verification – HTF-02 Blower & Thermocouple',
      summary: 'Worker completed bearing replacement and K-type thermocouple calibration.',
      riskLevel: 'high',
      aiRecommendation: 'Approve repair closure to restore HTF-02 to Operational status for Shift C.',
      evidenceSummary: 'Post-repair vibration: 1.3 mm/s (target < 2.5 mm/s); cert #CAL-9921.',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Rajesh Kulkarni',
      status: 'pending',
    },
    {
      requestCode: 'APR-2026-105',
      module: 'safety',
      requiredPermission: 'safety.close',
      entityType: 'safety_incident',
      entityId: seedSafety.id,
      entityCode: seedSafety.incidentCode,
      title: 'Safety Near-Miss Closure – SAF-2026-012',
      summary: 'Quench Bay Aisle 2 oil mist slick contained and drip guard installed.',
      riskLevel: 'medium',
      aiRecommendation: 'Approve closure after confirming secondary drip lip guard photo.',
      evidenceSummary: 'Exhaust suction verified and aisle slip-test cleared.',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Rajesh Kulkarni',
      status: 'pending',
    },
    {
      requestCode: 'APR-2026-106',
      module: 'quality',
      requiredPermission: 'quality.release',
      entityType: 'batch',
      entityId: holdBatch.id,
      entityCode: holdBatch.batchCode,
      title: 'Quality Hold Decision – BCH-2026-402 (EN353 Pinion Shaft)',
      summary: 'Predicted hardness 55.4 HRC vs 58.0 HRC target (Risk Score 0.78).',
      riskLevel: 'high',
      aiRecommendation: 'Hold for re-tempering or rework; do not release directly to customer dispatch.',
      evidenceSummary: 'SHAP top driver: +28°C Zone-2 over-temp & 4.8 mm/s blower vibration.',
      submittedByUid: 'dir-worker-01',
      submittedByName: 'Quality Prediction Model',
      status: 'pending',
    },
  ]);

  // 13. Notifications
  await db.insert(notifications).values([
    {
      targetRole: 'all',
      module: 'furnace_health',
      title: 'HTF-02 Vibration & Thermal Drift Alert',
      message: 'Continuous Carburizer 2 recorded 4.8 mm/s vibration and 938°C (+28°C overshoot). Maintenance order MNT-2026-041 active.',
      severity: 'critical',
      readBy: [],
    },
    {
      targetRole: 'approver',
      module: 'approvals',
      title: '6 Submissions Awaiting Review',
      message: 'Pending decisions for SCH-2026-118, CAPA-2026-024, WST-2026-018, MNT-2026-041, SAF-2026-012, and BCH-2026-402.',
      severity: 'warning',
      readBy: [],
    },
    {
      targetRole: 'worker',
      module: 'maintenance',
      title: 'Shift B Batch Assignment Updated',
      message: 'BCH-2026-403 assigned to Pit Tempering Furnace TMP-01 (450 kg 42CrMo4 Axle Spindle).',
      severity: 'info',
      readBy: [],
    },
  ]);

  // 14. Audit Trail
  await db.insert(auditLogs).values([
    {
      actorUid: 'dir-worker-01',
      actorName: 'Rajesh Kulkarni',
      actorRole: 'worker',
      action: 'SUBMIT_REPAIR_EVIDENCE',
      module: 'maintenance',
      entityCode: 'MNT-2026-041',
      previousState: 'assigned',
      newState: 'pending_verification',
      reason: 'Replaced pillow-block bearing and recalibrated Zone-2 thermocouple',
      isOverride: false,
    },
    {
      actorUid: 'system',
      actorName: 'Quality Prediction Service',
      actorRole: 'system',
      action: 'FLAG_BATCH_HOLD',
      module: 'quality',
      entityCode: 'BCH-2026-402',
      previousState: 'in_progress',
      newState: 'hold',
      reason: 'High quality risk (0.78) driven by Zone-2 over-temp and blower vibration',
      isOverride: false,
    },
  ]);
}
