export type Role = "owner" | "operator" | "client";

export type OperationType = "transplant" | "weeder" | "spray" | "harvest";

export type BookingStatus = "draft" | "confirmed" | "locked" | "done" | "cancelled";

export type AreaUnit = "ha" | "fen";

export interface Account {
  id: string;
  name: string;
  role: Role;
  email: string;
  phone: string;
  pin: string;
  clientId?: string;
  updatedAt: string;
}

export interface PhotoRef {
  id: string;
  name: string;
  driveFileId?: string;
}

export interface FieldConditions {
  waterDepth: boolean;
  leveled: boolean;
  bund: boolean;
  roadNear: boolean;
  appleSnail: boolean;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  note: string;
  updatedAt: string;
}

export interface Field {
  id: string;
  clientId: string;
  nickname: string;
  section: string;
  lotNumber: string;
  referenceArea: number | null;
  referenceUnit: AreaUnit;
  workArea: number;
  workUnit: AreaUnit;
  mapsUrl: string;
  photos: PhotoRef[];
  conditions: FieldConditions;
  conditionNote: string;
  updatedAt: string;
}

export interface MachinePool {
  id: string;
  operationType: OperationType;
  name: string;
  count: number;
  dailyCapacityHaEach: number;
  updatedAt: string;
}

export interface Booking {
  id: string;
  clientId: string;
  fieldId: string;
  operationType: OperationType;
  plannedDate: string;
  areaHa: number;
  machineUnits: number;
  windowStart: string;
  windowEnd: string;
  status: BookingStatus;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface SprayDetail {
  pesticideName: string;
  dosage: string;
  phiDays: number;
}

export interface HarvestDetail {
  weightKg: number;
  moisturePercent: number;
}

export interface FieldRecord {
  id: string;
  bookingId?: string;
  clientId: string;
  fieldId: string;
  operationType: OperationType;
  completedAt: string;
  operatorName: string;
  photos: PhotoRef[];
  note: string;
  spray?: SprayDetail;
  harvest?: HarvestDetail;
  pendingSync: boolean;
  createdAt: string;
  updatedAt: string;
}

export type HistoryAction = "create" | "update" | "delete" | "lock" | "unlock" | "confirm" | "sync" | "share";

export type EntityType = "client" | "field" | "booking" | "record" | "machine" | "account" | "farm";

export interface HistoryEntry {
  id: string;
  at: string;
  actor: string;
  action: HistoryAction;
  entityType: EntityType;
  entityId: string;
  summary: string;
}

export interface Tombstone {
  id: string;
  entityType: Exclude<EntityType, "farm">;
  at: string;
}

export interface FarmData {
  version: 1;
  farmName: string;
  ownerEmail: string;
  accounts: Account[];
  clients: Client[];
  fields: Field[];
  machines: MachinePool[];
  bookings: Booking[];
  records: FieldRecord[];
  history: HistoryEntry[];
  tombstones: Tombstone[];
  updatedAt: string;
}

export interface DriveLink {
  folderId: string;
  fileId: string;
}

export interface SessionState {
  mode: "demo" | "drive";
  accountId: string;
  drive?: DriveLink;
  lastSyncedAt?: string;
  dirty: boolean;
  forceOffline: boolean;
}

export interface GoogleConfig {
  clientId: string;
  apiKey: string;
}

export type Screen =
  | { name: "gate" }
  | { name: "today" }
  | { name: "bookings" }
  | { name: "booking"; id?: string }
  | { name: "fields" }
  | { name: "field"; id?: string; clientId?: string }
  | { name: "clients" }
  | { name: "client"; id?: string }
  | { name: "records" }
  | { name: "record"; id?: string; bookingId?: string }
  | { name: "schedule" }
  | { name: "machines" }
  | { name: "history" }
  | { name: "settings" }
  | { name: "more" };

export interface Actor {
  name: string;
  role: Role;
}
