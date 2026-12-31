import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface ShapFactor {
  feature: string;
  impact: number;
  detail: string;
}

export interface ScheduleSlot {
  batchCode: string;
  machineCode: string;
  partName: string;
  startHour: number;
  durationHours: number;
  priority: string;
}

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  name: text('name').notNull(),
  role: text('role').notNull().default('worker'), // 'worker' | 'approver' | 'admin'
  department: text('department').notNull().default('Heat Treatment Bay 1'),
  assignedMachineCodes: jsonb('assigned_machine_codes').$type<string[]>().notNull().default([]),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  isPlantOwner: boolean('is_plant_owner').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const machines = pgTable('machines', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  type: text('type').notNull(), // 'furnace' | 'quench' | 'tempering' | 'shot_blast' | 'cnc'
  department: text('department').notNull(),
  status: text('status').notNull().default('operational'), // 'operational' | 'warning' | 'critical' | 'maintenance'
  targetTempC: doublePrecision('target_temp_c').notNull().default(860),
  currentTempC: doublePrecision('current_temp_c').notNull().default(858),
  vibrationMmS: doublePrecision('vibration_mm_s').notNull().default(1.2),
  powerKw: doublePrecision('power_kw').notNull().default(94),
  healthScore: integer('health_score').notNull().default(94),
  anomalyReason: text('anomaly_reason').notNull().default('Nominal operation'),
  posX: doublePrecision('pos_x').notNull().default(0),
  posZ: doublePrecision('pos_z').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const furnaceReadings = pgTable('furnace_readings', {
  id: serial('id').primaryKey(),
  machineId: integer('machine_id').references(() => machines.id).notNull(),
  machineCode: text('machine_code').notNull(),
  temperatureC: doublePrecision('temperature_c').notNull(),
  vibrationMmS: doublePrecision('vibration_mm_s').notNull(),
  powerKw: doublePrecision('power_kw').notNull(),
  soakMinutes: integer('soak_minutes').notNull(),
  quenchTempC: doublePrecision('quench_temp_c').notNull().default(65),
  anomalyFlag: boolean('anomaly_flag').notNull().default(false),
  anomalyScore: doublePrecision('anomaly_score').notNull().default(0.1),
  notes: text('notes').notNull().default(''),
  recordedByUid: text('recorded_by_uid').notNull(),
  recordedByName: text('recorded_by_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const batches = pgTable('batches', {
  id: serial('id').primaryKey(),
  batchCode: text('batch_code').notNull().unique(),
  partName: text('part_name').notNull(),
  materialGrade: text('material_grade').notNull(),
  machineCode: text('machine_code').notNull(),
  shift: text('shift').notNull().default('Shift A'),
  targetHardnessHrc: doublePrecision('target_hardness_hrc').notNull().default(58),
  predictedHardnessHrc: doublePrecision('predicted_hardness_hrc').notNull().default(57.8),
  qualityRiskScore: doublePrecision('quality_risk_score').notNull().default(0.14),
  qualityRiskLevel: text('quality_risk_level').notNull().default('low'), // 'low' | 'medium' | 'high'
  shapFactors: jsonb('shap_factors').$type<ShapFactor[]>().notNull().default([]),
  energyKwh: doublePrecision('energy_kwh').notNull().default(420),
  energyIntensityKwhPerKg: doublePrecision('energy_intensity_kwh_per_kg').notNull().default(0.84),
  weightKg: doublePrecision('weight_kg').notNull().default(500),
  status: text('status').notNull().default('in_progress'), // 'scheduled' | 'in_progress' | 'completed' | 'hold' | 'released' | 'rework'
  assignedWorkerName: text('assigned_worker_name').notNull(),
  scheduledStart: text('scheduled_start').notNull(),
  scheduledEnd: text('scheduled_end').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const productionSchedules = pgTable('production_schedules', {
  id: serial('id').primaryKey(),
  scheduleCode: text('schedule_code').notNull().unique(),
  shiftName: text('shift_name').notNull(),
  horizonDate: text('horizon_date').notNull(),
  forecastDemandUnits: integer('forecast_demand_units').notNull(),
  optimizedUtilizationPct: doublePrecision('optimized_utilization_pct').notNull(),
  constraintsSummary: text('constraints_summary').notNull(),
  slots: jsonb('slots').$type<ScheduleSlot[]>().notNull().default([]),
  approvalStatus: text('approval_status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'send_back'
  submittedByUid: text('submitted_by_uid').notNull(),
  submittedByName: text('submitted_by_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const maintenanceOrders = pgTable('maintenance_orders', {
  id: serial('id').primaryKey(),
  orderCode: text('order_code').notNull().unique(),
  machineCode: text('machine_code').notNull(),
  sourceAlert: text('source_alert').notNull(),
  issueSummary: text('issue_summary').notNull(),
  priority: text('priority').notNull().default('high'), // 'low' | 'medium' | 'high' | 'critical'
  status: text('status').notNull().default('open'), // 'open' | 'assigned' | 'pending_verification' | 'closed' | 'rejected' | 'send_back'
  assignedToName: text('assigned_to_name').notNull(),
  workerFindings: text('worker_findings').notNull().default(''),
  repairEvidence: text('repair_evidence').notNull().default(''),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const capaCases = pgTable('capa_cases', {
  id: serial('id').primaryKey(),
  capaCode: text('capa_code').notNull().unique(),
  ncrRef: text('ncr_ref').notNull(),
  batchCode: text('batch_code').notNull(),
  title: text('title').notNull(),
  rootCause: text('root_cause').notNull(),
  correctiveAction: text('corrective_action').notNull(),
  preventiveAction: text('preventive_action').notNull(),
  evidenceNotes: text('evidence_notes').notNull().default(''),
  status: text('status').notNull().default('open'), // 'open' | 'in_review' | 'closed' | 'rejected' | 'send_back'
  ownerName: text('owner_name').notNull(),
  createdByUid: text('created_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const wasteLots = pgTable('waste_lots', {
  id: serial('id').primaryKey(),
  lotCode: text('lot_code').notNull().unique(),
  wasteType: text('waste_type').notNull(),
  classificationConfidence: doublePrecision('classification_confidence').notNull().default(0.92),
  hazardClass: text('hazard_class').notNull().default('Non-Hazardous Recyclable'),
  quantityKg: doublePrecision('quantity_kg').notNull(),
  machineCode: text('machine_code').notNull(),
  imageDataUrl: text('image_data_url').notNull().default(''),
  aiVisionNotes: text('ai_vision_notes').notNull().default(''),
  recommendedRecycler: text('recommended_recycler').notNull(),
  quotedRateInrPerKg: doublePrecision('quoted_rate_inr_per_kg').notNull().default(28),
  logisticsStatus: text('logistics_status').notNull().default('quote_pending'), // 'classified' | 'quote_pending' | 'approved_for_dispatch' | 'in_transit' | 'received_verified' | 'rejected' | 'send_back'
  transporterName: text('transporter_name').notNull().default('MIDC EcoHaul Logistics'),
  weighbridgeSlipRef: text('weighbridge_slip_ref').notNull().default(''),
  receiptWeightKg: doublePrecision('receipt_weight_kg'),
  submittedByUid: text('submitted_by_uid').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const safetyIncidents = pgTable('safety_incidents', {
  id: serial('id').primaryKey(),
  incidentCode: text('incident_code').notNull().unique(),
  type: text('type').notNull().default('near_miss'), // 'near_miss' | 'unsafe_condition' | 'ppe_alert' | 'minor_injury'
  locationZone: text('location_zone').notNull(),
  machineCode: text('machine_code').notNull(),
  description: text('description').notNull(),
  immediateAction: text('immediate_action').notNull(),
  correctiveMeasure: text('corrective_measure').notNull().default(''),
  severity: text('severity').notNull().default('medium'), // 'low' | 'medium' | 'high'
  status: text('status').notNull().default('reported'), // 'reported' | 'investigating' | 'pending_closure' | 'closed' | 'send_back'
  reportedByUid: text('reported_by_uid').notNull(),
  reportedByName: text('reported_by_name').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sustainabilityRecords = pgTable('sustainability_records', {
  id: serial('id').primaryKey(),
  periodLabel: text('period_label').notNull().unique(),
  totalEnergyKwh: doublePrecision('total_energy_kwh').notNull(),
  scope2EmissionsKgCo2e: doublePrecision('scope2_emissions_kg_co2e').notNull(),
  wasteGeneratedKg: doublePrecision('waste_generated_kg').notNull(),
  wasteRecoveredKg: doublePrecision('waste_recovered_kg').notNull(),
  recoveryRatePct: doublePrecision('recovery_rate_pct').notNull(),
  complianceStatus: text('compliance_status').notNull().default('review_pending'), // 'compliant' | 'review_pending' | 'action_required'
  evidenceSummary: text('evidence_summary').notNull(),
  approvalStatus: text('approval_status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'send_back'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sopDocuments = pgTable('sop_documents', {
  id: serial('id').primaryKey(),
  docCode: text('doc_code').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  version: text('version').notNull().default('v2.1'),
  approvedBy: text('approved_by').notNull(),
  content: text('content').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const approvalRequests = pgTable('approval_requests', {
  id: serial('id').primaryKey(),
  requestCode: text('request_code').notNull().unique(),
  module: text('module').notNull(), // 'quality' | 'production' | 'maintenance' | 'capa' | 'waste_quote' | 'waste_logistics' | 'safety' | 'sustainability' | 'compliance'
  requiredPermission: text('required_permission').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id').notNull(),
  entityCode: text('entity_code').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  riskLevel: text('risk_level').notNull().default('medium'), // 'low' | 'medium' | 'high' | 'critical'
  aiRecommendation: text('ai_recommendation').notNull(),
  evidenceSummary: text('evidence_summary').notNull(),
  submittedByUid: text('submitted_by_uid').notNull(),
  submittedByName: text('submitted_by_name').notNull(),
  status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected' | 'send_back'
  reviewerUid: text('reviewer_uid'),
  reviewerName: text('reviewer_name'),
  decisionComment: text('decision_comment'),
  decidedAt: timestamp('decided_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  targetRole: text('target_role').notNull().default('all'), // 'all' | 'worker' | 'approver' | 'admin'
  targetUid: text('target_uid'),
  module: text('module').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  severity: text('severity').notNull().default('info'), // 'info' | 'warning' | 'critical'
  readBy: jsonb('read_by').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid').notNull(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  module: text('module').notNull(),
  entityCode: text('entity_code').notNull(),
  previousState: text('previous_state').notNull().default(''),
  newState: text('new_state').notNull().default(''),
  reason: text('reason').notNull().default(''),
  isOverride: boolean('is_override').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
