import { addDays, isoAtTaipeiMorning, taipeiToday } from "./dates";
import type { Account, Booking, Client, FarmData, Field, FieldRecord, MachinePool } from "./types";

function conditions(partial: Partial<Field["conditions"]>): Field["conditions"] {
  return {
    waterDepth: false,
    leveled: false,
    bund: false,
    roadNear: false,
    appleSnail: false,
    ...partial,
  };
}

export function defaultMachines(at: string): MachinePool[] {
  return [
    { id: "mac-transplant", operationType: "transplant", name: "洋馬插秧機", count: 2, dailyCapacityHaEach: 1.5, updatedAt: at },
    { id: "mac-weeder", operationType: "weeder", name: "機器水鴨", count: 3, dailyCapacityHaEach: 2, updatedAt: at },
    { id: "mac-spray", operationType: "spray", name: "自走噴霧機", count: 1, dailyCapacityHaEach: 4, updatedAt: at },
    { id: "mac-harvest", operationType: "harvest", name: "久保田收割機", count: 1, dailyCapacityHaEach: 2, updatedAt: at },
  ];
}

export function emptyFarm(at = new Date().toISOString()): FarmData {
  const owner: Account = {
    id: "acc-owner",
    name: "老闆",
    role: "owner",
    email: "",
    phone: "",
    pin: "0000",
    updatedAt: at,
  };
  return {
    version: 1,
    farmName: "我的代耕班",
    ownerEmail: "",
    accounts: [owner],
    clients: [],
    fields: [],
    machines: defaultMachines(at),
    bookings: [],
    records: [],
    history: [
      {
        id: "hist-empty",
        at,
        actor: "系統",
        action: "create",
        entityType: "farm",
        entityId: "farm",
        summary: "建立空白農班",
      },
    ],
    tombstones: [],
    updatedAt: at,
  };
}

export function buildSeed(today = taipeiToday()): FarmData {
  const at = `${today}T00:00:00.000Z`;
  const accounts: Account[] = [
    { id: "acc-owner", name: "劉代耕", role: "owner", email: "", phone: "0910-220-118", pin: "0000", updatedAt: at },
    { id: "acc-operator", name: "阿財", role: "operator", email: "", phone: "0921-556-880", pin: "1111", updatedAt: at },
    {
      id: "acc-client",
      name: "吳田尾",
      role: "client",
      email: "",
      phone: "0955-772-441",
      pin: "2222",
      clientId: "cli-wu",
      updatedAt: at,
    },
  ];
  const clients: Client[] = [
    { id: "cli-chen", name: "陳水田", phone: "0912-334-567", note: "北片、南片同一天做可省路程。", updatedAt: at },
    { id: "cli-lin", name: "林秋香", phone: "0928-661-203", note: "用藥前先電話確認。", updatedAt: at },
    { id: "cli-zhang", name: "張稻生", phone: "0933-118-904", note: "收割穀要過磅，磅單交給案主。", updatedAt: at },
    { id: "cli-wu", name: "吳田尾", phone: "0955-772-441", note: "田埂還沒補好，插秧前再確認。", updatedAt: at },
  ];
  const fields: Field[] = [
    {
      id: "fld-chen-n",
      clientId: "cli-chen",
      nickname: "北片",
      section: "三條崙段",
      lotNumber: "0821",
      referenceArea: 1.15,
      referenceUnit: "ha",
      workArea: 1.2,
      workUnit: "ha",
      mapsUrl: "https://maps.google.com/?q=23.7975,120.4602",
      photos: [],
      conditions: conditions({ waterDepth: true, leveled: true, bund: true, roadNear: true }),
      conditionNote: "水位目前約 2 公分。",
      updatedAt: at,
    },
    {
      id: "fld-chen-s",
      clientId: "cli-chen",
      nickname: "南片",
      section: "三條崙段",
      lotNumber: "0835",
      referenceArea: 8.2,
      referenceUnit: "fen",
      workArea: 8,
      workUnit: "fen",
      mapsUrl: "",
      photos: [],
      conditions: conditions({ waterDepth: true, leveled: true, bund: true, appleSnail: true }),
      conditionNote: "道路要繞堤防，雨天先確認。有福壽螺。",
      updatedAt: at,
    },
    {
      id: "fld-lin",
      clientId: "cli-lin",
      nickname: "",
      section: "埔心段",
      lotNumber: "1204",
      referenceArea: 0.7,
      referenceUnit: "ha",
      workArea: 0.65,
      workUnit: "ha",
      mapsUrl: "",
      photos: [],
      conditions: conditions({ waterDepth: true, leveled: true, roadNear: true, appleSnail: true }),
      conditionNote: "田埂有一處偏低。福壽螺多，插秧後缺株要補。",
      updatedAt: at,
    },
    {
      id: "fld-zhang",
      clientId: "cli-zhang",
      nickname: "大坵",
      section: "河南段",
      lotNumber: "0456-1",
      referenceArea: 1.8,
      referenceUnit: "ha",
      workArea: 1.8,
      workUnit: "ha",
      mapsUrl: "",
      photos: [],
      conditions: conditions({ waterDepth: true, leveled: true, bund: true, roadNear: true }),
      conditionNote: "二期作準備收割。",
      updatedAt: at,
    },
    {
      id: "fld-wu",
      clientId: "cli-wu",
      nickname: "",
      section: "大橋段",
      lotNumber: "2108",
      referenceArea: 6,
      referenceUnit: "fen",
      workArea: 6,
      workUnit: "fen",
      mapsUrl: "",
      photos: [],
      conditions: conditions({ roadNear: true }),
      conditionNote: "田埂有缺口，尚未整平，插秧前請案主先處理。",
      updatedAt: at,
    },
  ];

  const bookings: Booking[] = [
    booking("bk-zhang-harvest", "cli-zhang", "fld-zhang", "harvest", today, 1.8, 1, "08:00", "17:00", "confirmed", "過磅單交給案主。", at),
    booking("bk-lin-harvest", "cli-lin", "fld-lin", "harvest", today, 0.65, 1, "08:00", "17:00", "confirmed", "若未過安全採收期不要下田。", at),
    booking("bk-wu-transplant", "cli-wu", "fld-wu", "transplant", addDays(today, 1), 0.6, 1, "06:30", "11:00", "draft", "先確認田埂補好。", at),
    booking("bk-chen-n-weeder", "cli-chen", "fld-chen-n", "weeder", addDays(today, 2), 1.2, 1, "07:00", "11:00", "confirmed", "北片秧苗已立穩。", at),
    booking("bk-chen-s-weeder", "cli-chen", "fld-chen-s", "weeder", addDays(today, 2), 0.8, 1, "07:00", "11:00", "draft", "南片插秧較晚，可能還太早。", at),
    booking("bk-cancelled", "cli-zhang", "fld-zhang", "harvest", today, 9, 1, "08:00", "12:00", "cancelled", "重複預約，已取消，不占產能。", at),
  ];

  const records: FieldRecord[] = [
    record("rec-chen-n-tp", "cli-chen", "fld-chen-n", "transplant", addDays(today, -18), "阿財", at),
    record("rec-chen-s-tp", "cli-chen", "fld-chen-s", "transplant", addDays(today, -4), "阿財", at),
    record("rec-lin-tp", "cli-lin", "fld-lin", "transplant", addDays(today, -40), "阿財", at),
    record("rec-lin-wd", "cli-lin", "fld-lin", "weeder", addDays(today, -25), "阿財", at),
    record("rec-lin-spray", "cli-lin", "fld-lin", "spray", addDays(today, -10), "劉代耕", at, {
      pesticideName: "賓克隆水懸劑",
      dosage: "每公頃 0.5 公升",
      phiDays: 21,
    }),
    record("rec-zhang-tp", "cli-zhang", "fld-zhang", "transplant", addDays(today, -90), "阿財", at),
    record("rec-zhang-wd", "cli-zhang", "fld-zhang", "weeder", addDays(today, -75), "阿財", at),
    record("rec-zhang-spray", "cli-zhang", "fld-zhang", "spray", addDays(today, -40), "劉代耕", at, {
      pesticideName: "菲克利乳劑",
      dosage: "每公頃 0.4 公升",
      phiDays: 14,
    }),
  ];

  return {
    version: 1,
    farmName: "西螺稻作代耕班",
    ownerEmail: "",
    accounts,
    clients,
    fields,
    machines: defaultMachines(at),
    bookings,
    records,
    history: [
      {
        id: "hist-seed",
        at,
        actor: "系統",
        action: "create",
        entityType: "farm",
        entityId: "farm",
        summary: "載入西螺稻作代耕班示範資料",
      },
      {
        id: "hist-seed-lin",
        at,
        actor: "劉代耕",
        action: "create",
        entityType: "record",
        entityId: "rec-lin-spray",
        summary: "完工回報：林秋香・埔心段 1204・灑藥・賓克隆水懸劑，安全採收期 21 天",
      },
      {
        id: "hist-seed-book",
        at,
        actor: "劉代耕",
        action: "confirm",
        entityType: "booking",
        entityId: "bk-zhang-harvest",
        summary: `確認預約：張稻生・河南段 0456-1・收割・${today}`,
      },
    ],
    tombstones: [],
    updatedAt: at,
  };
}

function booking(
  id: string,
  clientId: string,
  fieldId: string,
  operationType: Booking["operationType"],
  plannedDate: string,
  areaHa: number,
  machineUnits: number,
  windowStart: string,
  windowEnd: string,
  status: Booking["status"],
  note: string,
  at: string,
): Booking {
  return {
    id,
    clientId,
    fieldId,
    operationType,
    plannedDate,
    areaHa,
    machineUnits,
    windowStart,
    windowEnd,
    status,
    note,
    createdAt: at,
    updatedAt: at,
  };
}

function record(
  id: string,
  clientId: string,
  fieldId: string,
  operationType: FieldRecord["operationType"],
  day: string,
  operatorName: string,
  at: string,
  spray?: FieldRecord["spray"],
): FieldRecord {
  return {
    id,
    clientId,
    fieldId,
    operationType,
    completedAt: isoAtTaipeiMorning(day),
    operatorName,
    photos: [],
    note: "",
    spray,
    pendingSync: false,
    createdAt: at,
    updatedAt: at,
  };
}
