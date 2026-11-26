import { toHa } from "./area";
import { OPERATIONS } from "./operations";
import { assertCan, FarmError } from "./permissions";
import type {
  Account,
  Actor,
  Booking,
  BookingStatus,
  Client,
  FarmData,
  Field,
  FieldRecord,
  HistoryAction,
  HistoryEntry,
  MachinePool,
  SprayDetail,
  HarvestDetail,
  EntityType,
} from "./types";

const LOCKED_FIELDS = [
  "plannedDate",
  "areaHa",
  "fieldId",
  "clientId",
  "operationType",
  "machineUnits",
  "windowStart",
  "windowEnd",
] as const;

function now(): string {
  return new Date().toISOString();
}

export function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function stamp(data: FarmData, entry: HistoryEntry): FarmData {
  return {
    ...data,
    updatedAt: entry.at,
    history: [entry, ...data.history].slice(0, 400),
  };
}

function log(
  data: FarmData,
  actor: Actor,
  action: HistoryAction,
  entityType: EntityType,
  entityId: string,
  summary: string,
  patch: Partial<FarmData>,
): FarmData {
  const at = now();
  const entry: HistoryEntry = { id: uid("hist"), at, actor: actor.name, action, entityType, entityId, summary };
  return stamp({ ...data, ...patch, updatedAt: at }, entry);
}

function requireText(value: string, label: string): string {
  const text = value.trim();
  if (!text) throw new FarmError(`請填${label}`);
  return text;
}

function requireWindow(start: string, end: string): void {
  if (!start || !end || start >= end) throw new FarmError("結束時間要晚於開始時間");
}

export interface ClientInput {
  id?: string;
  name: string;
  phone: string;
  note: string;
}

export function saveClient(data: FarmData, input: ClientInput, actor: Actor): FarmData {
  assertCan(actor.role, "manageFarm");
  const name = requireText(input.name, "案主姓名");
  const phone = input.phone.trim();
  const at = now();
  if (input.id) {
    const current = data.clients.find((client) => client.id === input.id);
    if (!current) throw new FarmError("找不到案主");
    const next: Client = { ...current, name, phone, note: input.note.trim(), updatedAt: at };
    return log(data, actor, "update", "client", current.id, `修改案主：${name}`, {
      clients: data.clients.map((client) => (client.id === current.id ? next : client)),
    });
  }
  const created: Client = { id: uid("cli"), name, phone, note: input.note.trim(), updatedAt: at };
  return log(data, actor, "create", "client", created.id, `新增案主：${name}`, {
    clients: [...data.clients, created],
  });
}

export function deleteClient(data: FarmData, id: string, actor: Actor): FarmData {
  assertCan(actor.role, "manageFarm");
  const current = data.clients.find((client) => client.id === id);
  if (!current) throw new FarmError("找不到案主");
  if (data.fields.some((field) => field.clientId === id)) throw new FarmError("這位案主還有田區，請先處理田區");
  const at = now();
  return log(data, actor, "delete", "client", id, `刪除案主：${current.name}`, {
    clients: data.clients.filter((client) => client.id !== id),
    tombstones: [...data.tombstones, { id, entityType: "client", at }],
  });
}

export interface FieldInput {
  id?: string;
  clientId: string;
  nickname: string;
  section: string;
  lotNumber: string;
  referenceArea: number | null;
  referenceUnit: Field["referenceUnit"];
  workArea: number;
  workUnit: Field["workUnit"];
  mapsUrl: string;
  photos: Field["photos"];
  conditions: Field["conditions"];
  conditionNote: string;
}

export function saveField(data: FarmData, input: FieldInput, actor: Actor): FarmData {
  assertCan(actor.role, "editField");
  if (!data.clients.some((client) => client.id === input.clientId)) throw new FarmError("請選擇案主");
  const section = requireText(input.section, "地段");
  const lotNumber = requireText(input.lotNumber, "地號");
  const workHa = toHa(input.workArea, input.workUnit);
  if (!(workHa > 0) || workHa > 99) throw new FarmError("作業面積請填 0 以上、99 公頃以內");
  if (input.referenceArea !== null && (!(input.referenceArea > 0) || toHa(input.referenceArea, input.referenceUnit) > 99)) {
    throw new FarmError("參考面積不正確");
  }
  const at = now();
  if (input.id) {
    const current = data.fields.find((field) => field.id === input.id);
    if (!current) throw new FarmError("找不到田區");
    const next: Field = {
      ...current,
      ...input,
      id: current.id,
      section,
      lotNumber,
      nickname: input.nickname.trim(),
      mapsUrl: input.mapsUrl.trim(),
      conditionNote: input.conditionNote.trim(),
      updatedAt: at,
    };
    return log(data, actor, "update", "field", current.id, `修改田區：${section} ${lotNumber}`, {
      fields: data.fields.map((field) => (field.id === current.id ? next : field)),
    });
  }
  const created: Field = {
    id: uid("fld"),
    clientId: input.clientId,
    nickname: input.nickname.trim(),
    section,
    lotNumber,
    referenceArea: input.referenceArea,
    referenceUnit: input.referenceUnit,
    workArea: input.workArea,
    workUnit: input.workUnit,
    mapsUrl: input.mapsUrl.trim(),
    photos: input.photos,
    conditions: input.conditions,
    conditionNote: input.conditionNote.trim(),
    updatedAt: at,
  };
  return log(data, actor, "create", "field", created.id, `新增田區：${section} ${lotNumber}`, {
    fields: [...data.fields, created],
  });
}

export function deleteField(data: FarmData, id: string, actor: Actor): FarmData {
  assertCan(actor.role, "manageFarm");
  const current = data.fields.find((field) => field.id === id);
  if (!current) throw new FarmError("找不到田區");
  const active = data.bookings.some((booking) => booking.fieldId === id && booking.status !== "cancelled");
  if (active) throw new FarmError("這塊田還有預約，請先取消預約");
  const at = now();
  return log(data, actor, "delete", "field", id, `刪除田區：${current.section} ${current.lotNumber}`, {
    fields: data.fields.filter((field) => field.id !== id),
    tombstones: [...data.tombstones, { id, entityType: "field", at }],
  });
}

export interface BookingInput {
  id?: string;
  clientId: string;
  fieldId: string;
  operationType: Booking["operationType"];
  plannedDate: string;
  areaHa: number;
  machineUnits: number;
  windowStart: string;
  windowEnd: string;
  note: string;
  status: BookingStatus;
}

function bookingSummary(data: FarmData, booking: Booking): string {
  const client = data.clients.find((item) => item.id === booking.clientId)?.name ?? "案主";
  const field = data.fields.find((item) => item.id === booking.fieldId);
  const place = field ? `${field.section} ${field.lotNumber}` : "田區";
  return `${client}・${place}・${OPERATIONS[booking.operationType].short}・${booking.plannedDate}`;
}

function assertBookingShape(data: FarmData, input: BookingInput): void {
  const field = data.fields.find((item) => item.id === input.fieldId);
  if (!field || field.clientId !== input.clientId) throw new FarmError("請選擇這位案主的田區");
  if (!input.plannedDate) throw new FarmError("請選擇日期");
  if (!(input.areaHa > 0) || input.areaHa > 99) throw new FarmError("請填作業面積");
  if (!Number.isInteger(input.machineUnits) || input.machineUnits < 1 || input.machineUnits > 20) {
    throw new FarmError("使用台數請填 1 到 20");
  }
  requireWindow(input.windowStart, input.windowEnd);
  if (input.status === "done") throw new FarmError("請用完工回報把預約標成已完工");
}

export function saveBooking(data: FarmData, input: BookingInput, actor: Actor): FarmData {
  assertCan(actor.role, "editBooking");
  if (input.status === "locked") assertCan(actor.role, "lockBooking");
  assertBookingShape(data, input);
  const at = now();
  if (input.id) {
    const current = data.bookings.find((booking) => booking.id === input.id);
    if (!current) throw new FarmError("找不到預約");
    if (current.status === "cancelled" || current.status === "done") throw new FarmError("這筆預約不能再改");
    if (current.status === "locked") {
      const touched = LOCKED_FIELDS.some((key) => input[key] !== current[key]);
      if (touched || input.status !== "locked") throw new FarmError("這筆預約已鎖定，請老闆先解除鎖定");
    }
    const next: Booking = {
      ...current,
      clientId: input.clientId,
      fieldId: input.fieldId,
      operationType: input.operationType,
      plannedDate: input.plannedDate,
      areaHa: input.areaHa,
      machineUnits: input.machineUnits,
      windowStart: input.windowStart,
      windowEnd: input.windowEnd,
      note: input.note.trim(),
      status: input.status,
      updatedAt: at,
    };
    const action: HistoryAction = input.status === "locked" && current.status !== "locked" ? "lock" : input.status === "confirmed" && current.status === "draft" ? "confirm" : "update";
    const verb = action === "lock" ? "鎖定預約" : action === "confirm" ? "確認預約" : "修改預約";
    return log(data, actor, action, "booking", current.id, `${verb}：${bookingSummary(data, next)}`, {
      bookings: data.bookings.map((booking) => (booking.id === current.id ? next : booking)),
    });
  }
  const created: Booking = {
    id: uid("bk"),
    clientId: input.clientId,
    fieldId: input.fieldId,
    operationType: input.operationType,
    plannedDate: input.plannedDate,
    areaHa: input.areaHa,
    machineUnits: input.machineUnits,
    windowStart: input.windowStart,
    windowEnd: input.windowEnd,
    status: input.status,
    note: input.note.trim(),
    createdAt: at,
    updatedAt: at,
  };
  const action: HistoryAction = input.status === "locked" ? "lock" : input.status === "confirmed" ? "confirm" : "create";
  const verb = action === "lock" ? "建立並鎖定預約" : action === "confirm" ? "建立並確認預約" : "新增預約";
  return log(data, actor, action, "booking", created.id, `${verb}：${bookingSummary(data, created)}`, {
    bookings: [...data.bookings, created],
  });
}

export function setBookingStatus(data: FarmData, id: string, status: BookingStatus, actor: Actor): FarmData {
  const current = data.bookings.find((booking) => booking.id === id);
  if (!current) throw new FarmError("找不到預約");
  if (status === "locked" || current.status === "locked") assertCan(actor.role, "lockBooking");
  else assertCan(actor.role, "editBooking");
  if (current.status === status) return data;
  if (current.status === "done") throw new FarmError("已完工的預約不能改狀態");
  if (current.status === "cancelled") throw new FarmError("已取消的預約不能改狀態");
  const at = now();
  const next: Booking = { ...current, status, updatedAt: at };
  const action: HistoryAction =
    status === "locked" ? "lock" : current.status === "locked" ? "unlock" : status === "cancelled" ? "delete" : "confirm";
  const verb =
    action === "lock" ? "鎖定預約" : action === "unlock" ? "解除鎖定" : status === "cancelled" ? "取消預約" : "更新預約狀態";
  return log(data, actor, action, "booking", id, `${verb}：${bookingSummary(data, next)}`, {
    bookings: data.bookings.map((booking) => (booking.id === id ? next : booking)),
  });
}

export interface MachineInput {
  id?: string;
  operationType: MachinePool["operationType"];
  name: string;
  count: number;
  dailyCapacityHaEach: number;
}

export function saveMachine(data: FarmData, input: MachineInput, actor: Actor): FarmData {
  assertCan(actor.role, "manageMachines");
  const name = requireText(input.name, "機具名稱");
  if (!Number.isInteger(input.count) || input.count < 1 || input.count > 30) throw new FarmError("台數請填 1 到 30");
  if (!(input.dailyCapacityHaEach > 0) || input.dailyCapacityHaEach > 50) throw new FarmError("請填每台每日可做的公頃數");
  const at = now();
  if (input.id) {
    const current = data.machines.find((machine) => machine.id === input.id);
    if (!current) throw new FarmError("找不到機具");
    const next: MachinePool = { ...current, ...input, id: current.id, name, updatedAt: at };
    return log(data, actor, "update", "machine", current.id, `修改機具：${name} ${input.count} 台`, {
      machines: data.machines.map((machine) => (machine.id === current.id ? next : machine)),
    });
  }
  const created: MachinePool = {
    id: uid("mac"),
    operationType: input.operationType,
    name,
    count: input.count,
    dailyCapacityHaEach: input.dailyCapacityHaEach,
    updatedAt: at,
  };
  return log(data, actor, "create", "machine", created.id, `新增機具：${name}`, {
    machines: [...data.machines, created],
  });
}

export function deleteMachine(data: FarmData, id: string, actor: Actor): FarmData {
  assertCan(actor.role, "manageMachines");
  const current = data.machines.find((machine) => machine.id === id);
  if (!current) throw new FarmError("找不到機具");
  const at = now();
  return log(data, actor, "delete", "machine", id, `刪除機具：${current.name}`, {
    machines: data.machines.filter((machine) => machine.id !== id),
    tombstones: [...data.tombstones, { id, entityType: "machine", at }],
  });
}

export interface RecordInput {
  id?: string;
  bookingId?: string;
  clientId: string;
  fieldId: string;
  operationType: FieldRecord["operationType"];
  completedAt: string;
  operatorName: string;
  photos: FieldRecord["photos"];
  note: string;
  spray?: SprayDetail;
  harvest?: HarvestDetail;
}

function assertRecordShape(data: FarmData, input: RecordInput): void {
  const field = data.fields.find((item) => item.id === input.fieldId);
  if (!field || field.clientId !== input.clientId) throw new FarmError("請選擇田區");
  if (!input.completedAt) throw new FarmError("請填完工時間");
  requireText(input.operatorName, "操作員姓名");
  if (input.operationType === "spray") {
    if (!input.spray?.pesticideName.trim()) throw new FarmError("請填藥劑名稱");
    if (!input.spray.dosage.trim()) throw new FarmError("請填劑量");
    if (!Number.isFinite(input.spray.phiDays) || input.spray.phiDays < 0 || input.spray.phiDays > 365) {
      throw new FarmError("安全採收期請填 0 到 365 天");
    }
  }
  if (input.operationType === "harvest") {
    if (!input.harvest || !(input.harvest.weightKg >= 0) || input.harvest.weightKg > 1_000_000) {
      throw new FarmError("請填收割重量（公斤）");
    }
    if (!(input.harvest.moisturePercent >= 0) || input.harvest.moisturePercent > 100) {
      throw new FarmError("含水率請填 0 到 100");
    }
  }
}

export function saveRecord(data: FarmData, input: RecordInput, actor: Actor, pendingSync: boolean): FarmData {
  assertCan(actor.role, "record");
  assertRecordShape(data, input);
  const at = now();
  const spray = input.operationType === "spray" && input.spray
    ? {
        pesticideName: input.spray.pesticideName.trim(),
        dosage: input.spray.dosage.trim(),
        phiDays: Math.round(input.spray.phiDays),
      }
    : undefined;
  const harvest = input.operationType === "harvest" && input.harvest
    ? { weightKg: input.harvest.weightKg, moisturePercent: input.harvest.moisturePercent }
    : undefined;
  let bookings = data.bookings;
  if (input.bookingId) {
    const booking = data.bookings.find((item) => item.id === input.bookingId);
    if (!booking) throw new FarmError("找不到對應的預約");
    if (booking.fieldId !== input.fieldId || booking.operationType !== input.operationType) {
      throw new FarmError("完工回報和預約的田區或作業不一致");
    }
    bookings = data.bookings.map((item) =>
      item.id === booking.id ? { ...item, status: "done" as const, updatedAt: at } : item,
    );
  }
  const base: Omit<FieldRecord, "id" | "createdAt"> = {
    bookingId: input.bookingId,
    clientId: input.clientId,
    fieldId: input.fieldId,
    operationType: input.operationType,
    completedAt: input.completedAt,
    operatorName: input.operatorName.trim(),
    photos: input.photos,
    note: input.note.trim(),
    spray,
    harvest,
    pendingSync,
    updatedAt: at,
  };
  if (input.id) {
    const current = data.records.find((record) => record.id === input.id);
    if (!current) throw new FarmError("找不到紀錄");
    const next: FieldRecord = { ...current, ...base, id: current.id, createdAt: current.createdAt };
    return log(data, actor, "update", "record", current.id, `修改完工紀錄：${OPERATIONS[next.operationType].short}`, {
      records: data.records.map((record) => (record.id === current.id ? next : record)),
      bookings,
    });
  }
  const created: FieldRecord = { ...base, id: uid("rec"), createdAt: at };
  const syncNote = pendingSync ? "（離線，待同步）" : "";
  return log(
    data,
    actor,
    "create",
    "record",
    created.id,
    `完工回報：${bookingSummary(data, {
      ...created,
      plannedDate: created.completedAt.slice(0, 10),
      areaHa: 0,
      machineUnits: 0,
      windowStart: "",
      windowEnd: "",
      status: "done",
      note: "",
      createdAt: at,
      updatedAt: at,
    })}${syncNote}`,
    { records: [...data.records, created], bookings },
  );
}

export function saveAccount(data: FarmData, input: Omit<Account, "updatedAt" | "id"> & { id?: string }, actor: Actor): FarmData {
  assertCan(actor.role, "manageAccounts");
  const name = requireText(input.name, "姓名");
  if (!/^\d{4}$/.test(input.pin)) throw new FarmError("PIN 請設 4 位數字");
  if (input.role === "client" && !data.clients.some((client) => client.id === input.clientId)) {
    throw new FarmError("案主身分要綁定一位案主");
  }
  const at = now();
  if (input.id) {
    const current = data.accounts.find((account) => account.id === input.id);
    if (!current) throw new FarmError("找不到人員");
    if (current.role === "owner" && input.role !== "owner" && data.accounts.filter((account) => account.role === "owner").length === 1) {
      throw new FarmError("至少要留一位老闆");
    }
    const next: Account = {
      ...current,
      name,
      role: input.role,
      email: input.email.trim(),
      phone: input.phone.trim(),
      pin: input.pin,
      clientId: input.role === "client" ? input.clientId : undefined,
      updatedAt: at,
    };
    return log(data, actor, "update", "account", current.id, `修改人員：${name}`, {
      accounts: data.accounts.map((account) => (account.id === current.id ? next : account)),
    });
  }
  const created: Account = {
    id: uid("acc"),
    name,
    role: input.role,
    email: input.email.trim(),
    phone: input.phone.trim(),
    pin: input.pin,
    clientId: input.role === "client" ? input.clientId : undefined,
    updatedAt: at,
  };
  return log(data, actor, "create", "account", created.id, `新增人員：${name}`, {
    accounts: [...data.accounts, created],
  });
}

export function renameFarm(data: FarmData, farmName: string, actor: Actor): FarmData {
  assertCan(actor.role, "manageFarm");
  const name = requireText(farmName, "農班名稱");
  if (name === data.farmName) return data;
  return log(data, actor, "update", "farm", "farm", `農班改名：${name}`, { farmName: name });
}

export function withSyncCleared(data: FarmData, actor: Actor): FarmData {
  if (!data.records.some((record) => record.pendingSync)) return data;
  const at = now();
  return log(data, actor, "sync", "farm", "farm", "同步完工回報", {
    records: data.records.map((record) => (record.pendingSync ? { ...record, pendingSync: false, updatedAt: at } : record)),
  });
}

export function appendHistory(
  data: FarmData,
  actor: Actor,
  summary: string,
  action: HistoryAction = "update",
): FarmData {
  assertCan(actor.role, "manageFarm");
  return log(data, actor, action, "farm", "farm", summary, {});
}

export function describeBookingChange(before: Booking, after: Booking): string {
  const parts: string[] = [];
  if (before.plannedDate !== after.plannedDate) parts.push(`日期 ${before.plannedDate} → ${after.plannedDate}`);
  if (before.areaHa !== after.areaHa) parts.push(`面積 ${before.areaHa} → ${after.areaHa} 公頃`);
  if (before.windowStart !== after.windowStart || before.windowEnd !== after.windowEnd) {
    parts.push(`時段 ${before.windowStart}–${before.windowEnd} → ${after.windowStart}–${after.windowEnd}`);
  }
  if (before.machineUnits !== after.machineUnits) parts.push(`台數 ${before.machineUnits} → ${after.machineUnits}`);
  if (before.status !== after.status) parts.push(`狀態 ${before.status} → ${after.status}`);
  return parts.join("、");
}
