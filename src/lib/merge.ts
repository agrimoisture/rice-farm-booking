import type { FarmData, HistoryEntry, Tombstone } from "./types";

function newerById<T extends { id: string; updatedAt: string }>(left: T[], right: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of [...left, ...right]) {
    const prev = map.get(item.id);
    if (!prev || item.updatedAt > prev.updatedAt) map.set(item.id, item);
  }
  return [...map.values()];
}

function unionHistory(local: HistoryEntry[], remote: HistoryEntry[]): HistoryEntry[] {
  const map = new Map<string, HistoryEntry>();
  for (const entry of [...remote, ...local]) map.set(entry.id, entry);
  return [...map.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 400);
}

function unionTombstones(local: Tombstone[], remote: Tombstone[]): Tombstone[] {
  const map = new Map<string, Tombstone>();
  for (const tomb of [...remote, ...local]) {
    const key = `${tomb.entityType}:${tomb.id}`;
    const prev = map.get(key);
    if (!prev || tomb.at > prev.at) map.set(key, tomb);
  }
  return [...map.values()];
}

function alive<T extends { id: string; updatedAt: string }>(
  items: T[],
  tombstones: Tombstone[],
  entityType: Tombstone["entityType"],
): T[] {
  const dead = new Map(tombstones.filter((tomb) => tomb.entityType === entityType).map((tomb) => [tomb.id, tomb.at]));
  return items.filter((item) => {
    const at = dead.get(item.id);
    return !at || item.updatedAt > at;
  });
}

export function mergeFarm(local: FarmData, remote: FarmData): FarmData {
  const tombstones = unionTombstones(local.tombstones ?? [], remote.tombstones ?? []);
  const farmName = local.updatedAt > remote.updatedAt ? local.farmName : remote.farmName;
  return {
    version: 1,
    farmName,
    ownerEmail: local.ownerEmail || remote.ownerEmail,
    accounts: alive(newerById(remote.accounts, local.accounts), tombstones, "account"),
    clients: alive(newerById(remote.clients, local.clients), tombstones, "client"),
    fields: alive(newerById(remote.fields, local.fields), tombstones, "field"),
    machines: alive(newerById(remote.machines, local.machines), tombstones, "machine"),
    bookings: alive(newerById(remote.bookings, local.bookings), tombstones, "booking"),
    records: alive(newerById(remote.records, local.records), tombstones, "record"),
    history: unionHistory(local.history ?? [], remote.history ?? []),
    tombstones,
    updatedAt: new Date().toISOString(),
  };
}

export function parseFarmData(input: unknown): FarmData {
  if (!input || typeof input !== "object") throw new Error("檔案不是 JSON 物件");
  const data = input as Partial<FarmData>;
  if (data.version !== 1) throw new Error("無法讀取這個版本的資料");
  if (!Array.isArray(data.clients) || !Array.isArray(data.fields) || !Array.isArray(data.bookings)) {
    throw new Error("資料缺少案主、田區或預約");
  }
  return {
    version: 1,
    farmName: typeof data.farmName === "string" && data.farmName.trim() ? data.farmName : "我的代耕班",
    ownerEmail: typeof data.ownerEmail === "string" ? data.ownerEmail : "",
    accounts: Array.isArray(data.accounts) ? data.accounts : [],
    clients: data.clients,
    fields: data.fields,
    machines: Array.isArray(data.machines) ? data.machines : [],
    bookings: data.bookings,
    records: Array.isArray(data.records) ? data.records : [],
    history: Array.isArray(data.history) ? data.history : [],
    tombstones: Array.isArray(data.tombstones) ? data.tombstones : [],
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : new Date().toISOString(),
  };
}

export function safeHttpUrl(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}
