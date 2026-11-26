import type { Account, Booking, Client, FarmData, Field, FieldRecord, HistoryEntry } from "./types";

export function currentAccount(data: FarmData, accountId: string): Account | null {
  return data.accounts.find((account) => account.id === accountId) ?? null;
}

export function visibleClients(data: FarmData, account: Account | null): Client[] {
  if (account?.role === "client") return data.clients.filter((client) => client.id === account.clientId);
  return data.clients.slice().sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
}

export function visibleFields(data: FarmData, account: Account | null): Field[] {
  const clients = new Set(visibleClients(data, account).map((client) => client.id));
  return data.fields.filter((field) => clients.has(field.clientId));
}

export function visibleBookings(data: FarmData, account: Account | null): Booking[] {
  const fields = new Set(visibleFields(data, account).map((field) => field.id));
  return data.bookings.filter((booking) => fields.has(booking.fieldId));
}

export function visibleRecords(data: FarmData, account: Account | null): FieldRecord[] {
  const fields = new Set(visibleFields(data, account).map((field) => field.id));
  return data.records.filter((record) => fields.has(record.fieldId));
}

export function visibleHistory(data: FarmData, account: Account | null): HistoryEntry[] {
  if (account?.role !== "client") return data.history;
  const ids = new Set<string>([
    ...visibleClients(data, account).map((client) => client.id),
    ...visibleFields(data, account).map((field) => field.id),
    ...visibleBookings(data, account).map((booking) => booking.id),
    ...visibleRecords(data, account).map((record) => record.id),
  ]);
  return data.history.filter((entry) => ids.has(entry.entityId));
}

export function clientName(data: FarmData, id: string): string {
  return data.clients.find((client) => client.id === id)?.name ?? "（已刪除的案主）";
}

export function fieldLabel(data: FarmData, id: string): string {
  const field = data.fields.find((item) => item.id === id);
  if (!field) return "（已刪除的田）";
  return field.nickname ? `${field.nickname}・${field.section} ${field.lotNumber}` : `${field.section} ${field.lotNumber}`;
}

export function photoIds(data: FarmData): string[] {
  const ids = new Set<string>();
  for (const field of data.fields) for (const photo of field.photos) ids.add(photo.id);
  for (const record of data.records) for (const photo of record.photos) ids.add(photo.id);
  return [...ids];
}
