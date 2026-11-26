import type { FarmData, GoogleConfig, SessionState } from "./types";

const DB_NAME = "rice-field-ops";
const DB_VERSION = 1;

export interface StoredPhoto {
  id: string;
  name: string;
  blob: Blob;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("kv", "readonly").objectStore("kv").get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("kv", "readwrite").objectStore("kv").put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export function farmKey(mode: "demo" | "drive"): string {
  return mode === "demo" ? "farm:demo" : "farm:drive";
}

export async function loadFarm(mode: "demo" | "drive"): Promise<FarmData | null> {
  return kvGet<FarmData>(farmKey(mode));
}

export async function saveFarm(mode: "demo" | "drive", data: FarmData): Promise<void> {
  await kvSet(farmKey(mode), data);
}

export async function loadSession(): Promise<SessionState | null> {
  return kvGet<SessionState>("session");
}

export async function saveSession(session: SessionState | null): Promise<void> {
  if (!session) {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction("kv", "readwrite").objectStore("kv").delete("session");
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
    return;
  }
  await kvSet("session", session);
}

export async function loadGoogleConfig(): Promise<GoogleConfig> {
  return (await kvGet<GoogleConfig>("google")) ?? { clientId: "", apiKey: "" };
}

export async function saveGoogleConfig(config: GoogleConfig): Promise<void> {
  await kvSet("google", config);
}

export async function savePhoto(photo: StoredPhoto): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction("photos", "readwrite").objectStore("photos").put(photo, photo.id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export async function loadPhoto(id: string): Promise<StoredPhoto | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("photos", "readonly").objectStore("photos").get(id);
    request.onsuccess = () => resolve((request.result as StoredPhoto | undefined) ?? null);
    request.onerror = () => reject(request.error);
  });
}

export async function deletePhoto(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction("photos", "readwrite").objectStore("photos").delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}
