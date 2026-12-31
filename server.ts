import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import path from 'path';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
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
} from './src/db/schema.ts';
import { ensurePlantSeeded } from './src/db/seed.ts';
import {
  getOrCreateAuthUser,
  ROLE_DEFAULT_PERMISSIONS,
  switchOwnerRole,
  userHasPermission,
} from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  computeDemandForecast,
  generateOptimizedSchedule,
  matchRecyclerForWaste,
  predictBatchQualityAndEnergy,
  scoreFurnaceReading,
} from './src/services/mlEngine.ts';
import {
  answerSopWithGemini,
  classifyWasteWithGemini,
  explainQualityOrCapaWithGemini,
} from './src/services/ai.ts';

const app = express();
const PORT = 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'udyog-sarathi' });
});

async function loadAuthenticatedUser(req: AuthRequest) {
  await ensurePlantSeeded();
  const uid = req.user!.uid;
  const email = req.user!.email ?? 'operator@midc-forge.in';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  return getOrCreateAuthUser(uid, email, name);
}

// Get current user profile + role
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await loadAuthenticatedUser(req);
    res.json({ user: dbUser });
  } catch (error) {
    console.error('GET /api/auth/me error:', error);
    res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load profile' });
  }
});

// Switch operational role (strictly restricted to the plant owner for multi-role evaluation)
app.post('/api/auth/switch-role', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ role: z.enum(['worker', 'approver', 'admin']) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid role selection.' });
    return;
  }
  try {
    await loadAuthenticatedUser(req);
    const updated = await switchOwnerRole(req.user!.uid, parsed.data.role);
    res.json({ user: updated });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Failed to switch role';
    res.status(msg.startsWith('Forbidden') ? 403 : 500).json({ error: msg });
  }
});

// Unified Workspace Bootstrap (respects role-based data visibility)
app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await loadAuthenticatedUser(req);

    const [
      allMachines,
      allReadings,
      allBatches,
      allSchedules,
      allMaintenance,
      allCapa,
      allWaste,
      allSafety,
      allSustainability,
      allSops,
      allApprovals,
      allNotifications,
      allUsers,
      allAudit,
    ] = await Promise.all([
      db.select().from(machines).orderBy(machines.code),
      db.select().from(furnaceReadings).orderBy(desc(furnaceReadings.createdAt)).limit(30),
      db.select().from(batches).orderBy(desc(batches.createdAt)),
      db.select().from(productionSchedules).orderBy(desc(productionSchedules.createdAt)),
      db.select().from(maintenanceOrders).orderBy(desc(maintenanceOrders.createdAt)),
      db.select().from(capaCases).orderBy(desc(capaCases.createdAt)),
      db.select().from(wasteLots).orderBy(desc(wasteLots.createdAt)),
      db.select().from(safetyIncidents).orderBy(desc(safetyIncidents.createdAt)),
      db.select().from(sustainabilityRecords).orderBy(desc(sustainabilityRecords.createdAt)),
      db.select().from(sopDocuments).orderBy(sopDocuments.docCode),
      db.select().from(approvalRequests).orderBy(desc(approvalRequests.createdAt)),
      db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(40),
      currentUser.role === 'admin'
        ? db.select().from(users).orderBy(users.id)
        : Promise.resolve([]),
      currentUser.role === 'admin' || currentUser.role === 'approver'
        ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50)
        : Promise.resolve([]),
    ]);

    const visibleNotifications = allNotifications.filter(
      (n) =>
        currentUser.role === 'admin' ||
        n.targetRole === 'all' ||
        n.targetRole === currentUser.role ||
        n.targetUid === currentUser.uid,
    );

    const forecast = computeDemandForecast(1380);

    res.json({
      user: currentUser,
      machines: allMachines,
      readings: allReadings,
      batches: allBatches,
      schedules: allSchedules,
      maintenanceOrders: allMaintenance,
      capaCases: allCapa,
      wasteLots: allWaste,
      safetyIncidents: allSafety,
      sustainabilityRecords: allSustainability,
      sopDocuments: allSops,
      approvalRequests: allApprovals,
      notifications: visibleNotifications,
      users: allUsers,
      auditLogs: allAudit,
      forecast,
    });
  } catch (error) {
    console.error('GET /api/workspace error:', error);
    res.status(500).json({ error: 'Failed to load plant workspace data.' });
  }
});

// Module 04: Log Furnace Reading -> Triggers Anomaly Alert & Maintenance Order
app.post('/api/readings', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    machineCode: z.string().min(2),
    temperatureC: z.number().min(20).max(1400),
    vibrationMmS: z.number().min(0).max(30),
    powerKw: z.number().min(1).max(600),
    soakMinutes: z.number().int().min(10).max(600),
    quenchTempC: z.number().min(15).max(200),
    notes: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid furnace reading inputs.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    if (
      currentUser.role === 'worker' &&
      currentUser.assignedMachineCodes.length > 0 &&
      !currentUser.assignedMachineCodes.includes(parsed.data.machineCode)
    ) {
      res.status(403).json({
        error: `Machine ${parsed.data.machineCode} is not in your assigned bay scope.`,
      });
      return;
    }

    const [machine] = await db
      .select()
      .from(machines)
      .where(eq(machines.code, parsed.data.machineCode))
      .limit(1);

    if (!machine) {
      res.status(404).json({ error: 'Machine not found.' });
      return;
    }

    const scored = scoreFurnaceReading({
      temperatureC: parsed.data.temperatureC,
      targetTempC: machine.targetTempC,
      vibrationMmS: parsed.data.vibrationMmS,
      powerKw: parsed.data.powerKw,
    });

    const [reading] = await db
      .insert(furnaceReadings)
      .values({
        machineId: machine.id,
        machineCode: machine.code,
        temperatureC: parsed.data.temperatureC,
        vibrationMmS: parsed.data.vibrationMmS,
        powerKw: parsed.data.powerKw,
        soakMinutes: parsed.data.soakMinutes,
        quenchTempC: parsed.data.quenchTempC,
        anomalyFlag: scored.anomalyFlag,
        anomalyScore: scored.anomalyScore,
        notes: parsed.data.notes ?? '',
        recordedByUid: currentUser.uid,
        recordedByName: currentUser.name,
      })
      .returning();

    await db
      .update(machines)
      .set({
        currentTempC: parsed.data.temperatureC,
        vibrationMmS: parsed.data.vibrationMmS,
        powerKw: parsed.data.powerKw,
        healthScore: scored.healthScore,
        status: scored.status,
        anomalyReason: scored.anomalyReason,
        updatedAt: new Date(),
      })
      .where(eq(machines.id, machine.id));

    let createdOrder = null;
    if (scored.anomalyFlag) {
      const orderCode = `MNT-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      const [order] = await db
        .insert(maintenanceOrders)
        .values({
          orderCode,
          machineCode: machine.code,
          sourceAlert: `Furnace Health Anomaly (Score ${scored.anomalyScore})`,
          issueSummary: scored.anomalyReason,
          priority: scored.status === 'critical' ? 'critical' : 'high',
          status: 'assigned',
          assignedToName: currentUser.name,
          workerFindings: parsed.data.notes ?? 'Auto-generated from anomalous furnace reading.',
          createdByUid: currentUser.uid,
        })
        .returning();
      createdOrder = order;

      await db.insert(notifications).values({
        targetRole: 'admin',
        module: 'furnace_health',
        title: `Anomaly Detected on ${machine.code}`,
        message: `${scored.anomalyReason}. Work order ${orderCode} created and assigned.`,
        severity: scored.status === 'critical' ? 'critical' : 'warning',
        readBy: [],
      });
    }

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'LOG_FURNACE_READING',
      module: 'furnace_health',
      entityCode: machine.code,
      previousState: machine.status,
      newState: scored.status,
      reason: scored.anomalyReason,
      isOverride: false,
    });

    res.json({ reading, scoring: scored, createdOrder });
  } catch (error) {
    console.error('POST /api/readings error:', error);
    res.status(500).json({ error: 'Failed to record furnace reading.' });
  }
});

// Module 01 & 02: Predict Batch Quality (SHAP) & Energy Intensity
app.post('/api/batches', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    partName: z.string().min(2),
    materialGrade: z.string().min(2),
    machineCode: z.string().min(2),
    shift: z.string().min(2),
    targetHardnessHrc: z.number().min(20).max(70),
    furnaceTempC: z.number().min(50).max(1300),
    vibrationMmS: z.number().min(0).max(25),
    soakMinutes: z.number().int().min(15).max(600),
    quenchTempC: z.number().min(15).max(200),
    weightKg: z.number().min(10).max(10000),
    powerKw: z.number().min(5).max(500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid batch prediction parameters.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const [machine] = await db
      .select()
      .from(machines)
      .where(eq(machines.code, parsed.data.machineCode))
      .limit(1);

    const targetTempC = machine?.targetTempC ?? 870;
    const prediction = predictBatchQualityAndEnergy({
      materialGrade: parsed.data.materialGrade,
      targetHardnessHrc: parsed.data.targetHardnessHrc,
      furnaceTempC: parsed.data.furnaceTempC,
      targetTempC,
      vibrationMmS: parsed.data.vibrationMmS,
      soakMinutes: parsed.data.soakMinutes,
      quenchTempC: parsed.data.quenchTempC,
      weightKg: parsed.data.weightKg,
      powerKw: parsed.data.powerKw,
    });

    const batchCode = `BCH-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const initialStatus = prediction.qualityRiskLevel === 'high' ? 'hold' : 'completed';

    const [batch] = await db
      .insert(batches)
      .values({
        batchCode,
        partName: parsed.data.partName,
        materialGrade: parsed.data.materialGrade,
        machineCode: parsed.data.machineCode,
        shift: parsed.data.shift,
        targetHardnessHrc: parsed.data.targetHardnessHrc,
        predictedHardnessHrc: prediction.predictedHardnessHrc,
        qualityRiskScore: prediction.qualityRiskScore,
        qualityRiskLevel: prediction.qualityRiskLevel,
        shapFactors: prediction.shapFactors,
        energyKwh: prediction.energyKwh,
        energyIntensityKwhPerKg: prediction.energyIntensityKwhPerKg,
        weightKg: parsed.data.weightKg,
        status: initialStatus,
        assignedWorkerName: currentUser.name,
        scheduledStart: '14:00',
        scheduledEnd: '18:00',
      })
      .returning();

    if (prediction.qualityRiskLevel !== 'low') {
      const reqCode = `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
      await db.insert(approvalRequests).values({
        requestCode: reqCode,
        module: 'quality',
        requiredPermission: 'quality.release',
        entityType: 'batch',
        entityId: batch.id,
        entityCode: batch.batchCode,
        title: `Batch Quality Review – ${batch.batchCode} (${batch.partName})`,
        summary: `Predicted ${prediction.predictedHardnessHrc} HRC vs ${batch.targetHardnessHrc} HRC target. Risk score ${prediction.qualityRiskScore}.`,
        riskLevel: prediction.qualityRiskLevel,
        aiRecommendation:
          prediction.qualityRiskLevel === 'high'
            ? 'Place on Quality Hold and trigger metallurgical verification / CAPA.'
            : 'Review SHAP temperature & quench drivers prior to release.',
        evidenceSummary: prediction.shapFactors.map((s) => `${s.feature}: ${s.detail}`).join(' | '),
        submittedByUid: currentUser.uid,
        submittedByName: currentUser.name,
        status: 'pending',
      });

      await db.insert(notifications).values({
        targetRole: 'approver',
        module: 'quality',
        title: `Quality Review Required: ${batch.batchCode}`,
        message: `${batch.partName} flagged ${prediction.qualityRiskLevel.toUpperCase()} risk (${prediction.qualityRiskScore}).`,
        severity: prediction.qualityRiskLevel === 'high' ? 'critical' : 'warning',
        readBy: [],
      });
    }

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'CREATE_BATCH_PREDICTION',
      module: 'quality',
      entityCode: batch.batchCode,
      previousState: 'none',
      newState: initialStatus,
      reason: `Risk ${prediction.qualityRiskLevel} (${prediction.qualityRiskScore})`,
      isOverride: false,
    });

    res.json({ batch, prediction });
  } catch (error) {
    console.error('POST /api/batches error:', error);
    res.status(500).json({ error: 'Failed to create batch prediction.' });
  }
});

// Module 09: Intelligent Production Scheduling (Constraint-Aware)
app.post('/api/schedules/optimize', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    shiftName: z.string().min(2),
    horizonDate: z.string().min(4),
    forecastDemandUnits: z.number().int().min(100).max(50000),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid schedule optimization parameters.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const allMachines = await db.select().from(machines);
    const opt = generateOptimizedSchedule({
      shiftName: parsed.data.shiftName,
      horizonDate: parsed.data.horizonDate,
      forecastDemandUnits: parsed.data.forecastDemandUnits,
      availableMachines: allMachines.map((m) => ({ code: m.code, status: m.status })),
    });

    const scheduleCode = `SCH-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const [schedule] = await db
      .insert(productionSchedules)
      .values({
        scheduleCode,
        shiftName: parsed.data.shiftName,
        horizonDate: parsed.data.horizonDate,
        forecastDemandUnits: parsed.data.forecastDemandUnits,
        optimizedUtilizationPct: opt.optimizedUtilizationPct,
        constraintsSummary: opt.constraintsSummary,
        slots: opt.slots,
        approvalStatus: 'pending',
        submittedByUid: currentUser.uid,
        submittedByName: currentUser.name,
      })
      .returning();

    await db.insert(approvalRequests).values({
      requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      module: 'production',
      requiredPermission: 'schedule.approve',
      entityType: 'production_schedule',
      entityId: schedule.id,
      entityCode: schedule.scheduleCode,
      title: `Production Schedule – ${schedule.shiftName}`,
      summary: `${opt.slots.length} batch slots optimized at ${opt.optimizedUtilizationPct}% bay utilization.`,
      riskLevel: 'medium',
      aiRecommendation: 'Approve constrained schedule for shift execution.',
      evidenceSummary: opt.constraintsSummary,
      submittedByUid: currentUser.uid,
      submittedByName: currentUser.name,
      status: 'pending',
    });

    await db.insert(notifications).values({
      targetRole: 'approver',
      module: 'production',
      title: `Schedule Submitted: ${schedule.scheduleCode}`,
      message: `${schedule.shiftName} awaiting schedule.approve verification.`,
      severity: 'info',
      readBy: [],
    });

    res.json({ schedule });
  } catch (error) {
    console.error('POST /api/schedules/optimize error:', error);
    res.status(500).json({ error: 'Failed to optimize production schedule.' });
  }
});

// Module 10: Worker submits maintenance findings & repair evidence for Approver verification
app.patch('/api/maintenance/:id/worker-update', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    workerFindings: z.string().min(5),
    repairEvidence: z.string().min(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Valid findings and repair evidence are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const [existing] = await db
      .select()
      .from(maintenanceOrders)
      .where(eq(maintenanceOrders.id, id))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Maintenance order not found.' });
      return;
    }

    const [updated] = await db
      .update(maintenanceOrders)
      .set({
        workerFindings: parsed.data.workerFindings,
        repairEvidence: parsed.data.repairEvidence,
        status: 'pending_verification',
        updatedAt: new Date(),
      })
      .where(eq(maintenanceOrders.id, id))
      .returning();

    await db.insert(approvalRequests).values({
      requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      module: 'maintenance',
      requiredPermission: 'maintenance.verify',
      entityType: 'maintenance_order',
      entityId: updated.id,
      entityCode: updated.orderCode,
      title: `Repair Verification – ${updated.machineCode} (${updated.orderCode})`,
      summary: updated.issueSummary,
      riskLevel: updated.priority === 'critical' ? 'high' : 'medium',
      aiRecommendation: 'Verify repair evidence before restoring machine to full operational status.',
      evidenceSummary: `${parsed.data.workerFindings} | Evidence: ${parsed.data.repairEvidence}`,
      submittedByUid: currentUser.uid,
      submittedByName: currentUser.name,
      status: 'pending',
    });

    await db.insert(notifications).values({
      targetRole: 'approver',
      module: 'maintenance',
      title: `Repair Evidence Submitted: ${updated.orderCode}`,
      message: `${currentUser.name} submitted inspection & repair evidence for ${updated.machineCode}.`,
      severity: 'warning',
      readBy: [],
    });

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'SUBMIT_MAINTENANCE_EVIDENCE',
      module: 'maintenance',
      entityCode: updated.orderCode,
      previousState: existing.status,
      newState: 'pending_verification',
      reason: parsed.data.workerFindings,
      isOverride: false,
    });

    res.json({ order: updated });
  } catch (error) {
    console.error('PATCH /api/maintenance/:id/worker-update error:', error);
    res.status(500).json({ error: 'Failed to update maintenance work order.' });
  }
});

// Module 11: Create CAPA Case & queue for closure review
app.post('/api/capa', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    ncrRef: z.string().min(2),
    batchCode: z.string().min(2),
    title: z.string().min(3),
    rootCause: z.string().min(5),
    correctiveAction: z.string().min(5),
    preventiveAction: z.string().min(5),
    evidenceNotes: z.string().min(3),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete root cause, corrective, and preventive details are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const capaCode = `CAPA-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const [capa] = await db
      .insert(capaCases)
      .values({
        capaCode,
        ...parsed.data,
        status: 'in_review',
        ownerName: currentUser.name,
        createdByUid: currentUser.uid,
      })
      .returning();

    await db.insert(approvalRequests).values({
      requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      module: 'capa',
      requiredPermission: 'capa.verify',
      entityType: 'capa_case',
      entityId: capa.id,
      entityCode: capa.capaCode,
      title: `CAPA Closure – ${capa.ncrRef} (${capa.batchCode})`,
      summary: capa.title,
      riskLevel: 'high',
      aiRecommendation: 'Verify root-cause depth and preventive interlock evidence before closure.',
      evidenceSummary: `${capa.correctiveAction} | ${capa.evidenceNotes}`,
      submittedByUid: currentUser.uid,
      submittedByName: currentUser.name,
      status: 'pending',
    });

    await db.insert(notifications).values({
      targetRole: 'approver',
      module: 'capa',
      title: `CAPA Submitted for Verification: ${capa.capaCode}`,
      message: `${capa.title} (${capa.batchCode}) awaits capa.verify sign-off.`,
      severity: 'warning',
      readBy: [],
    });

    res.json({ capa });
  } catch (error) {
    console.error('POST /api/capa error:', error);
    res.status(500).json({ error: 'Failed to create CAPA case.' });
  }
});

// Module 05, 06 & 12: Waste Vision Classification (Gemini) + Recycler Match + Quotation Approval
app.post('/api/waste/classify', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    machineCode: z.string().min(2),
    quantityKg: z.number().min(1).max(100000),
    description: z.string().optional(),
    imageDataUrl: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid machine code and waste quantity are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);

    let imageBase64: string | undefined;
    let mimeType: string | undefined;
    if (parsed.data.imageDataUrl && parsed.data.imageDataUrl.startsWith('data:image/')) {
      const match = parsed.data.imageDataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        imageBase64 = match[2];
      }
    }

    const aiVision = await classifyWasteWithGemini({
      imageBase64,
      mimeType,
      description: parsed.data.description,
    });

    const recyclerMatch = matchRecyclerForWaste(aiVision.wasteType, parsed.data.quantityKg);
    const lotCode = `WST-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;

    const [lot] = await db
      .insert(wasteLots)
      .values({
        lotCode,
        wasteType: aiVision.wasteType,
        classificationConfidence: Number(aiVision.confidence.toFixed(2)),
        hazardClass: recyclerMatch.hazardClass,
        quantityKg: parsed.data.quantityKg,
        machineCode: parsed.data.machineCode,
        imageDataUrl: parsed.data.imageDataUrl ? parsed.data.imageDataUrl.slice(0, 180000) : '',
        aiVisionNotes: aiVision.visionNotes,
        recommendedRecycler: recyclerMatch.recommendedRecycler,
        quotedRateInrPerKg: recyclerMatch.quotedRateInrPerKg,
        logisticsStatus: 'quote_pending',
        submittedByUid: currentUser.uid,
      })
      .returning();

    await db.insert(approvalRequests).values({
      requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      module: 'waste_quote',
      requiredPermission: 'waste.quote.approve',
      entityType: 'waste_lot',
      entityId: lot.id,
      entityCode: lot.lotCode,
      title: `Recycler Quotation – ${lot.lotCode} (${lot.quantityKg} kg ${lot.wasteType})`,
      summary: `Matched to ${lot.recommendedRecycler} at ₹${lot.quotedRateInrPerKg}/kg.`,
      riskLevel: lot.hazardClass.includes('Hazardous') ? 'high' : 'low',
      aiRecommendation: `Approve quotation; ${recyclerMatch.recoveryRoute}.`,
      evidenceSummary: `CV Confidence ${Math.round(lot.classificationConfidence * 100)}% · ${aiVision.visionNotes}`,
      submittedByUid: currentUser.uid,
      submittedByName: currentUser.name,
      status: 'pending',
    });

    await db.insert(notifications).values({
      targetRole: 'approver',
      module: 'waste_quote',
      title: `Waste Lot Classified: ${lot.lotCode}`,
      message: `${lot.wasteType} (${lot.quantityKg} kg) matched to ${lot.recommendedRecycler}.`,
      severity: 'info',
      readBy: [],
    });

    res.json({ lot, recyclerMatch });
  } catch (error) {
    console.error('POST /api/waste/classify error:', error);
    const msg = error instanceof Error ? error.message : 'Waste vision classification failed.';
    res.status(500).json({ error: msg });
  }
});

// Module 12: Submit Waste Dispatch / Receipt Reconciliation for Verification
app.patch('/api/waste/:id/logistics', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    transporterName: z.string().min(2),
    weighbridgeSlipRef: z.string().min(2),
    receiptWeightKg: z.number().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Transporter, weighbridge slip ref, and weight are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const [lot] = await db
      .update(wasteLots)
      .set({
        transporterName: parsed.data.transporterName,
        weighbridgeSlipRef: parsed.data.weighbridgeSlipRef,
        receiptWeightKg: parsed.data.receiptWeightKg,
        logisticsStatus: 'in_transit',
      })
      .where(eq(wasteLots.id, id))
      .returning();

    if (!lot) {
      res.status(404).json({ error: 'Waste lot not found.' });
      return;
    }

    const variancePct = Math.abs(
      ((parsed.data.receiptWeightKg - lot.quantityKg) / Math.max(1, lot.quantityKg)) * 100,
    ).toFixed(1);

    await db.insert(approvalRequests).values({
      requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      module: 'waste_logistics',
      requiredPermission: 'waste.logistics.verify',
      entityType: 'waste_lot',
      entityId: lot.id,
      entityCode: lot.lotCode,
      title: `Receipt Reconciliation – ${lot.lotCode}`,
      summary: `Dispatched ${lot.quantityKg} kg vs Weighbridge ${parsed.data.receiptWeightKg} kg (${variancePct}% variance).`,
      riskLevel: Number(variancePct) > 2 ? 'high' : 'low',
      aiRecommendation:
        Number(variancePct) <= 1.5
          ? 'Weight within ±1.5% MPCB tolerance. Approve verified receipt.'
          : 'Weight variance exceeds 1.5% tolerance; check weighbridge slip before approval.',
      evidenceSummary: `Transporter: ${parsed.data.transporterName} | Slip: ${parsed.data.weighbridgeSlipRef}`,
      submittedByUid: currentUser.uid,
      submittedByName: currentUser.name,
      status: 'pending',
    });

    res.json({ lot });
  } catch (error) {
    console.error('PATCH /api/waste/:id/logistics error:', error);
    res.status(500).json({ error: 'Failed to update waste logistics.' });
  }
});

// Module 13: Worker Safety & Near-Miss Reporting
app.post('/api/safety', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    type: z.enum(['near_miss', 'unsafe_condition', 'ppe_alert', 'minor_injury']),
    locationZone: z.string().min(2),
    machineCode: z.string().min(2),
    description: z.string().min(5),
    immediateAction: z.string().min(3),
    correctiveMeasure: z.string().optional(),
    severity: z.enum(['low', 'medium', 'high']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete safety incident fields are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const incidentCode = `SAF-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    const hasClosureEvidence = Boolean(parsed.data.correctiveMeasure && parsed.data.correctiveMeasure.trim().length > 4);

    const [incident] = await db
      .insert(safetyIncidents)
      .values({
        incidentCode,
        type: parsed.data.type,
        locationZone: parsed.data.locationZone,
        machineCode: parsed.data.machineCode,
        description: parsed.data.description,
        immediateAction: parsed.data.immediateAction,
        correctiveMeasure: parsed.data.correctiveMeasure ?? '',
        severity: parsed.data.severity,
        status: hasClosureEvidence ? 'pending_closure' : 'reported',
        reportedByUid: currentUser.uid,
        reportedByName: currentUser.name,
      })
      .returning();

    if (hasClosureEvidence) {
      await db.insert(approvalRequests).values({
        requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
        module: 'safety',
        requiredPermission: 'safety.close',
        entityType: 'safety_incident',
        entityId: incident.id,
        entityCode: incident.incidentCode,
        title: `Safety Incident Closure – ${incident.incidentCode}`,
        summary: `${incident.type.replace('_', ' ')} at ${incident.locationZone} (${incident.machineCode}).`,
        riskLevel: incident.severity,
        aiRecommendation: 'Verify immediate containment and physical corrective action before closure.',
        evidenceSummary: `Immediate: ${incident.immediateAction} | Corrective: ${incident.correctiveMeasure}`,
        submittedByUid: currentUser.uid,
        submittedByName: currentUser.name,
        status: 'pending',
      });
    }

    await db.insert(notifications).values({
      targetRole: 'admin',
      module: 'safety',
      title: `Safety Report Logged: ${incident.incidentCode}`,
      message: `${incident.severity.toUpperCase()} ${incident.type.replace('_', ' ')} at ${incident.locationZone}.`,
      severity: incident.severity === 'high' ? 'critical' : 'warning',
      readBy: [],
    });

    res.json({ incident });
  } catch (error) {
    console.error('POST /api/safety error:', error);
    res.status(500).json({ error: 'Failed to submit safety report.' });
  }
});

// Module 07: Submit Sustainability & Compliance Period for Approval
app.post('/api/sustainability/submit', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    recordId: z.number().int(),
    evidenceSummary: z.string().min(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Evidence summary is required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const [rec] = await db
      .update(sustainabilityRecords)
      .set({
        evidenceSummary: parsed.data.evidenceSummary,
        approvalStatus: 'pending',
        complianceStatus: 'review_pending',
      })
      .where(eq(sustainabilityRecords.id, parsed.data.recordId))
      .returning();

    if (!rec) {
      res.status(404).json({ error: 'Sustainability record not found.' });
      return;
    }

    await db.insert(approvalRequests).values({
      requestCode: `APR-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`,
      module: 'sustainability',
      requiredPermission: 'sustainability.approve',
      entityType: 'sustainability_record',
      entityId: rec.id,
      entityCode: rec.periodLabel,
      title: `Sustainability & Compliance Review – ${rec.periodLabel}`,
      summary: `Scope-2: ${rec.scope2EmissionsKgCo2e} kgCO2e · Waste Recovery: ${rec.recoveryRatePct}%.`,
      riskLevel: 'low',
      aiRecommendation: 'Cross-check utility kWh totals and MPCB waste manifests before signing off.',
      evidenceSummary: parsed.data.evidenceSummary,
      submittedByUid: currentUser.uid,
      submittedByName: currentUser.name,
      status: 'pending',
    });

    res.json({ record: rec });
  } catch (error) {
    console.error('POST /api/sustainability/submit error:', error);
    res.status(500).json({ error: 'Failed to submit sustainability review.' });
  }
});

// Unified Approval Centre: Approve / Reject / Send Back (Strict RBAC + Audit Trail)
app.post('/api/approvals/:id/decide', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    decision: z.enum(['approved', 'rejected', 'send_back']),
    comment: z.string().min(3),
    isOverride: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Decision and a reason/comment (min 3 chars) are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    const [request] = await db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.id, id))
      .limit(1);

    if (!request) {
      res.status(404).json({ error: 'Approval request not found.' });
      return;
    }

    const isOverride = Boolean(parsed.data.isOverride);
    if (isOverride) {
      if (currentUser.role !== 'admin' || !userHasPermission(currentUser, 'approval.override')) {
        res.status(403).json({ error: 'Forbidden: Only authorized Administrators may override decisions.' });
        return;
      }
    } else if (!userHasPermission(currentUser, request.requiredPermission)) {
      res.status(403).json({
        error: `Forbidden: Missing required authority (${request.requiredPermission}).`,
      });
      return;
    }

    const previousStatus = request.status;
    const { decision, comment } = parsed.data;

    const [updatedReq] = await db
      .update(approvalRequests)
      .set({
        status: decision,
        reviewerUid: currentUser.uid,
        reviewerName: currentUser.name,
        decisionComment: comment,
        decidedAt: new Date(),
      })
      .where(eq(approvalRequests.id, id))
      .returning();

    // Propagate decision to target module entity
    if (request.entityType === 'production_schedule') {
      await db
        .update(productionSchedules)
        .set({ approvalStatus: decision })
        .where(eq(productionSchedules.id, request.entityId));
    } else if (request.entityType === 'maintenance_order') {
      const nextMaintStatus = decision === 'approved' ? 'closed' : decision;
      const [order] = await db
        .update(maintenanceOrders)
        .set({ status: nextMaintStatus, updatedAt: new Date() })
        .where(eq(maintenanceOrders.id, request.entityId))
        .returning();

      if (decision === 'approved' && order) {
        await db
          .update(machines)
          .set({
            status: 'operational',
            healthScore: 95,
            vibrationMmS: 1.3,
            anomalyReason: `Verified repair (${order.orderCode})`,
            updatedAt: new Date(),
          })
          .where(eq(machines.code, order.machineCode));
      }
    } else if (request.entityType === 'capa_case') {
      await db
        .update(capaCases)
        .set({ status: decision === 'approved' ? 'closed' : decision })
        .where(eq(capaCases.id, request.entityId));
    } else if (request.entityType === 'waste_lot') {
      const nextWasteStatus =
        request.module === 'waste_quote'
          ? decision === 'approved'
            ? 'approved_for_dispatch'
            : decision
          : decision === 'approved'
            ? 'received_verified'
            : decision;
      await db
        .update(wasteLots)
        .set({ logisticsStatus: nextWasteStatus })
        .where(eq(wasteLots.id, request.entityId));
    } else if (request.entityType === 'safety_incident') {
      await db
        .update(safetyIncidents)
        .set({ status: decision === 'approved' ? 'closed' : decision })
        .where(eq(safetyIncidents.id, request.entityId));
    } else if (request.entityType === 'batch') {
      await db
        .update(batches)
        .set({ status: decision === 'approved' ? 'released' : decision === 'rejected' ? 'rework' : 'hold' })
        .where(eq(batches.id, request.entityId));
    } else if (request.entityType === 'sustainability_record') {
      await db
        .update(sustainabilityRecords)
        .set({
          approvalStatus: decision,
          complianceStatus: decision === 'approved' ? 'compliant' : 'action_required',
        })
        .where(eq(sustainabilityRecords.id, request.entityId));
    }

    // Notify submitter and Administrator
    await db.insert(notifications).values([
      {
        targetRole: 'worker',
        targetUid: request.submittedByUid,
        module: request.module,
        title: `${request.entityCode}: ${decision.replace('_', ' ').toUpperCase()}`,
        message: `${currentUser.name} decided "${decision.replace('_', ' ')}": ${comment}`,
        severity: decision === 'rejected' ? 'critical' : decision === 'send_back' ? 'warning' : 'info',
        readBy: [],
      },
      {
        targetRole: 'admin',
        module: request.module,
        title: `Approval Decision Logged (${request.entityCode})`,
        message: `${currentUser.name} (${currentUser.role}) marked ${request.title} as ${decision.replace('_', ' ')}.`,
        severity: isOverride ? 'warning' : 'info',
        readBy: [],
      },
    ]);

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: isOverride ? 'ADMIN_OVERRIDE_DECISION' : 'APPROVAL_DECISION',
      module: request.module,
      entityCode: request.entityCode,
      previousState: previousStatus,
      newState: decision,
      reason: comment,
      isOverride,
    });

    res.json({ request: updatedReq });
  } catch (error) {
    console.error('POST /api/approvals/:id/decide error:', error);
    res.status(500).json({ error: 'Failed to process approval decision.' });
  }
});

// Module 08: Industrial GenAI Assistant (Grounded in Approved SOPs)
app.post('/api/ai/sop-chat', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({ question: z.string().min(3).max(1000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid question.' });
    return;
  }

  try {
    await loadAuthenticatedUser(req);
    const [sops, allMachines, pendingApprovals] = await Promise.all([
      db.select().from(sopDocuments),
      db.select().from(machines),
      db.select().from(approvalRequests).where(eq(approvalRequests.status, 'pending')),
    ]);

    const livePlantContext =
      `Machines: ${allMachines.map((m) => `${m.code} (${m.status}, ${m.currentTempC}°C, vib ${m.vibrationMmS} mm/s)`).join('; ')}. ` +
      `Pending approvals: ${pendingApprovals.length}.`;

    const result = await answerSopWithGemini({
      question: parsed.data.question,
      sops: sops.map((s) => ({
        docCode: s.docCode,
        title: s.title,
        version: s.version,
        content: s.content,
      })),
      livePlantContext,
    });

    res.json(result);
  } catch (error) {
    console.error('POST /api/ai/sop-chat error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'SOP Assistant failed to respond.',
    });
  }
});

// Module 01 / 11: Gemini Engineering Explanation
app.post('/api/ai/explain', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    topic: z.enum(['quality', 'capa']),
    payload: z.record(z.string(), z.unknown()),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid explanation topic and payload required.' });
    return;
  }

  try {
    await loadAuthenticatedUser(req);
    const result = await explainQualityOrCapaWithGemini({
      topic: parsed.data.topic,
      payload: parsed.data.payload,
    });
    res.json(result);
  } catch (error) {
    console.error('POST /api/ai/explain error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'AI explanation failed.',
    });
  }
});

// Admin: Manage Users & Permissions
app.post('/api/admin/users', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    role: z.enum(['worker', 'approver', 'admin']),
    department: z.string().min(2),
    assignedMachineCodes: z.array(z.string()),
    permissions: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid user details are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    if (currentUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Administrator role required.' });
      return;
    }

    const uid = `staff-${Date.now()}`;
    const perms =
      parsed.data.permissions && parsed.data.permissions.length > 0
        ? parsed.data.permissions
        : ROLE_DEFAULT_PERMISSIONS[parsed.data.role];

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email: parsed.data.email,
        name: parsed.data.name,
        role: parsed.data.role,
        department: parsed.data.department,
        assignedMachineCodes: parsed.data.assignedMachineCodes,
        permissions: perms,
        isPlantOwner: false,
        active: true,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'CREATE_USER',
      module: 'admin',
      entityCode: created.email,
      previousState: 'none',
      newState: `${created.role} (${created.department})`,
      reason: 'Provisioned plant team member',
      isOverride: false,
    });

    res.json({ user: created });
  } catch (error) {
    console.error('POST /api/admin/users error:', error);
    res.status(500).json({ error: 'Failed to create user.' });
  }
});

app.patch('/api/admin/users/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    role: z.enum(['worker', 'approver', 'admin']),
    department: z.string().min(2),
    active: z.boolean(),
    permissions: z.array(z.string()),
    assignedMachineCodes: z.array(z.string()),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Invalid user update payload.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    if (currentUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Administrator role required.' });
      return;
    }

    const [updated] = await db
      .update(users)
      .set(parsed.data)
      .where(eq(users.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'UPDATE_USER_RBAC',
      module: 'admin',
      entityCode: updated.email,
      previousState: 'updated',
      newState: `${updated.role} | active=${updated.active}`,
      reason: 'Administrator RBAC permission update',
      isOverride: false,
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/admin/users/:id error:', error);
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

// Admin: Publish SOP Document Version
app.post('/api/sops', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    docCode: z.string().min(3),
    title: z.string().min(4),
    category: z.string().min(2),
    version: z.string().min(2),
    content: z.string().min(15),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Complete SOP document fields are required.' });
    return;
  }

  try {
    const currentUser = await loadAuthenticatedUser(req);
    if (currentUser.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Only Administrators can publish SOP versions.' });
      return;
    }

    const [doc] = await db
      .insert(sopDocuments)
      .values({
        ...parsed.data,
        approvedBy: currentUser.name,
      })
      .onConflictDoUpdate({
        target: sopDocuments.docCode,
        set: {
          title: parsed.data.title,
          category: parsed.data.category,
          version: parsed.data.version,
          content: parsed.data.content,
          approvedBy: currentUser.name,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db.insert(auditLogs).values({
      actorUid: currentUser.uid,
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action: 'PUBLISH_SOP_DOCUMENT',
      module: 'genai_sop',
      entityCode: doc.docCode,
      previousState: 'draft',
      newState: doc.version,
      reason: `Published ${doc.title}`,
      isOverride: false,
    });

    res.json({ sop: doc });
  } catch (error) {
    console.error('POST /api/sops error:', error);
    res.status(500).json({ error: 'Failed to publish SOP document.' });
  }
});

// Notifications mark read
app.post('/api/notifications/mark-read', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentUser = await loadAuthenticatedUser(req);
    const all = await db.select().from(notifications);
    await Promise.all(
      all
        .filter((n) => !n.readBy.includes(currentUser.uid))
        .map((n) =>
          db
            .update(notifications)
            .set({ readBy: [...n.readBy, currentUser.uid] })
            .where(eq(notifications.id, n.id)),
        ),
    );
    res.json({ ok: true });
  } catch (error) {
    console.error('POST /api/notifications/mark-read error:', error);
    res.status(500).json({ error: 'Failed to mark notifications read.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Udyog Sarathi server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
