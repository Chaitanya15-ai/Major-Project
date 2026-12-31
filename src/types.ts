export type UserRole = 'worker' | 'approver' | 'admin';

export interface AppUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  assignedMachineCodes: string[];
  permissions: string[];
  isPlantOwner: boolean;
  active: boolean;
  createdAt: string;
}

export interface Machine {
  id: number;
  code: string;
  name: string;
  type: string;
  department: string;
  status: 'operational' | 'warning' | 'critical' | 'maintenance';
  targetTempC: number;
  currentTempC: number;
  vibrationMmS: number;
  powerKw: number;
  healthScore: number;
  anomalyReason: string;
  posX: number;
  posZ: number;
  updatedAt: string;
}

export interface FurnaceReading {
  id: number;
  machineId: number;
  machineCode: string;
  temperatureC: number;
  vibrationMmS: number;
  powerKw: number;
  soakMinutes: number;
  quenchTempC: number;
  anomalyFlag: boolean;
  anomalyScore: number;
  notes: string;
  recordedByUid: string;
  recordedByName: string;
  createdAt: string;
}

export interface ShapFactor {
  feature: string;
  impact: number;
  detail: string;
}

export interface Batch {
  id: number;
  batchCode: string;
  partName: string;
  materialGrade: string;
  machineCode: string;
  shift: string;
  targetHardnessHrc: number;
  predictedHardnessHrc: number;
  qualityRiskScore: number;
  qualityRiskLevel: 'low' | 'medium' | 'high';
  shapFactors: ShapFactor[];
  energyKwh: number;
  energyIntensityKwhPerKg: number;
  weightKg: number;
  status: string;
  assignedWorkerName: string;
  scheduledStart: string;
  scheduledEnd: string;
  createdAt: string;
}

export interface ScheduleSlot {
  batchCode: string;
  machineCode: string;
  partName: string;
  startHour: number;
  durationHours: number;
  priority: string;
}

export interface ProductionSchedule {
  id: number;
  scheduleCode: string;
  shiftName: string;
  horizonDate: string;
  forecastDemandUnits: number;
  optimizedUtilizationPct: number;
  constraintsSummary: string;
  slots: ScheduleSlot[];
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'send_back';
  submittedByUid: string;
  submittedByName: string;
  createdAt: string;
}

export interface MaintenanceOrder {
  id: number;
  orderCode: string;
  machineCode: string;
  sourceAlert: string;
  issueSummary: string;
  priority: string;
  status: string;
  assignedToName: string;
  workerFindings: string;
  repairEvidence: string;
  createdByUid: string;
  createdAt: string;
  updatedAt: string;
}

export interface CapaCase {
  id: number;
  capaCode: string;
  ncrRef: string;
  batchCode: string;
  title: string;
  rootCause: string;
  correctiveAction: string;
  preventiveAction: string;
  evidenceNotes: string;
  status: string;
  ownerName: string;
  createdByUid: string;
  createdAt: string;
}

export interface WasteLot {
  id: number;
  lotCode: string;
  wasteType: string;
  classificationConfidence: number;
  hazardClass: string;
  quantityKg: number;
  machineCode: string;
  imageDataUrl: string;
  aiVisionNotes: string;
  recommendedRecycler: string;
  quotedRateInrPerKg: number;
  logisticsStatus: string;
  transporterName: string;
  weighbridgeSlipRef: string;
  receiptWeightKg: number | null;
  submittedByUid: string;
  createdAt: string;
}

export interface SafetyIncident {
  id: number;
  incidentCode: string;
  type: string;
  locationZone: string;
  machineCode: string;
  description: string;
  immediateAction: string;
  correctiveMeasure: string;
  severity: string;
  status: string;
  reportedByUid: string;
  reportedByName: string;
  createdAt: string;
}

export interface SustainabilityRecord {
  id: number;
  periodLabel: string;
  totalEnergyKwh: number;
  scope2EmissionsKgCo2e: number;
  wasteGeneratedKg: number;
  wasteRecoveredKg: number;
  recoveryRatePct: number;
  complianceStatus: string;
  evidenceSummary: string;
  approvalStatus: string;
  createdAt: string;
}

export interface SopDocument {
  id: number;
  docCode: string;
  title: string;
  category: string;
  version: string;
  approvedBy: string;
  content: string;
  updatedAt: string;
}

export interface ApprovalRequest {
  id: number;
  requestCode: string;
  module: string;
  requiredPermission: string;
  entityType: string;
  entityId: number;
  entityCode: string;
  title: string;
  summary: string;
  riskLevel: string;
  aiRecommendation: string;
  evidenceSummary: string;
  submittedByUid: string;
  submittedByName: string;
  status: 'pending' | 'approved' | 'rejected' | 'send_back';
  reviewerUid: string | null;
  reviewerName: string | null;
  decisionComment: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface NotificationItem {
  id: number;
  targetRole: string;
  targetUid: string | null;
  module: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  readBy: string[];
  createdAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  entityCode: string;
  previousState: string;
  newState: string;
  reason: string;
  isOverride: boolean;
  createdAt: string;
}

export interface ForecastPoint {
  month: string;
  predictedUnits: number;
  lowerBound: number;
  upperBound: number;
}

export interface WorkspaceData {
  user: AppUser;
  machines: Machine[];
  readings: FurnaceReading[];
  batches: Batch[];
  schedules: ProductionSchedule[];
  maintenanceOrders: MaintenanceOrder[];
  capaCases: CapaCase[];
  wasteLots: WasteLot[];
  safetyIncidents: SafetyIncident[];
  sustainabilityRecords: SustainabilityRecord[];
  sopDocuments: SopDocument[];
  approvalRequests: ApprovalRequest[];
  notifications: NotificationItem[];
  users: AppUser[];
  auditLogs: AuditLogEntry[];
  forecast: ForecastPoint[];
}
