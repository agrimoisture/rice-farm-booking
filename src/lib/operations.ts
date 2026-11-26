import type { BookingStatus, FieldConditions, OperationType, Role } from "./types";

export interface OperationMeta {
  label: string;
  short: string;
  defaultWindow: { start: string; end: string };
  timeHint: string;
  weatherNote?: string;
  sequenceHint: string;
}

export const OPERATION_ORDER: OperationType[] = ["transplant", "weeder", "spray", "harvest"];

export const OPERATIONS: Record<OperationType, OperationMeta> = {
  transplant: {
    label: "插秧",
    short: "插秧",
    defaultWindow: { start: "06:30", end: "11:00" },
    timeHint: "建議清晨到午前，避開正午高溫。水位約 1–3 公分。",
    sequenceHint: "整地完成後再插。插完才排機器水鴨。",
  },
  weeder: {
    label: "機器水鴨除草",
    short: "水鴨",
    defaultWindow: { start: "07:00", end: "11:30" },
    timeHint: "插秧後約 10–20 天、秧苗立穩再下田。",
    sequenceHint: "一定排在插秧之後。太早容易傷苗，太晚雜草已大。",
  },
  spray: {
    label: "灑藥",
    short: "灑藥",
    defaultWindow: { start: "06:00", end: "09:00" },
    timeHint: "清晨或傍晚、風小的時段。",
    weatherNote: "灑藥請自行看天氣：降雨、強風或重露水就改期。本版不連線氣象。",
    sequenceHint: "完工要記下藥名、劑量與安全採收期，收割前核對。",
  },
  harvest: {
    label: "收割",
    short: "收割",
    defaultWindow: { start: "08:00", end: "17:00" },
    timeHint: "選晴天、稻穗乾。記下重量與含水率。",
    weatherNote: "收割請自行看天氣：下雨或稻穀未乾就改期。本版不連線氣象。",
    sequenceHint: "要先過最近一次灑藥的安全採收期。",
  },
};

export const STATUS_LABEL: Record<BookingStatus, string> = {
  draft: "草稿",
  confirmed: "已確認",
  locked: "已鎖定",
  done: "已完工",
  cancelled: "已取消",
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: "老闆",
  operator: "操作員",
  client: "案主",
};

export const CONDITION_FIELDS: { key: keyof FieldConditions; label: string; hint: string }[] = [
  { key: "waterDepth", label: "水深", hint: "水位適合這次要做的作業" },
  { key: "leveled", label: "整平", hint: "田面平整，機具走得穩" },
  { key: "bund", label: "田埂", hint: "田埂完整，不會漏水" },
  { key: "roadNear", label: "道路近", hint: "機具進得了田。沒勾代表道路較遠" },
  { key: "appleSnail", label: "福壽螺", hint: "田裡有福壽螺，插秧後留意缺株" },
];

export const OP_CHIP: Record<OperationType, string> = {
  transplant: "bg-emerald-800 text-white",
  weeder: "bg-teal-700 text-white",
  spray: "bg-amber-800 text-white",
  harvest: "bg-stone-700 text-white",
};

export const OP_BAR: Record<OperationType, string> = {
  transplant: "bg-emerald-700",
  weeder: "bg-teal-600",
  spray: "bg-amber-700",
  harvest: "bg-stone-600",
};
