"use client";

import { bookingsCsv } from "@/lib/csv";
import {
  downloadFarm,
  downloadPhoto,
  fileParents,
  findOrCreateFarm,
  openDrivePicker,
  requestDriveToken,
  shareFile,
  uploadFarm,
  uploadPhoto,
} from "@/lib/drive";
import {
  loadFarm,
  loadGoogleConfig,
  loadPhoto,
  loadSession,
  saveFarm,
  saveGoogleConfig,
  savePhoto,
  saveSession,
} from "@/lib/idb";
import { mergeFarm, parseFarmData } from "@/lib/merge";
import {
  appendHistory,
  deleteClient as deleteClientData,
  deleteField as deleteFieldData,
  deleteMachine as deleteMachineData,
  saveAccount as saveAccountData,
  saveBooking as saveBookingData,
  saveClient as saveClientData,
  saveField as saveFieldData,
  saveMachine as saveMachineData,
  saveRecord as saveRecordData,
  setBookingStatus as setBookingStatusData,
  renameFarm as renameFarmData,
  uid,
  withSyncCleared,
  type BookingInput,
  type ClientInput,
  type FieldInput,
  type MachineInput,
  type RecordInput,
} from "@/lib/mutate";
import { compressImage } from "@/lib/photos";
import { FarmError } from "@/lib/permissions";
import { buildSeed, emptyFarm } from "@/lib/seed";
import type { Account, Actor, BookingStatus, FarmData, GoogleConfig, PhotoRef, Screen, SessionState } from "@/lib/types";
import { currentAccount, photoIds } from "@/lib/view";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";

interface FarmContextValue {
  ready: boolean;
  data: FarmData | null;
  session: SessionState | null;
  account: Account | null;
  offline: boolean;
  online: boolean;
  busy: string | null;
  toast: string | null;
  google: GoogleConfig;
  screen: Screen;
  canGoBack: boolean;
  pendingCount: number;
  photoUrl: (id: string) => string | undefined;
  go: (screen: Screen) => void;
  push: (screen: Screen) => void;
  back: () => void;
  notify: (message: string) => void;
  enterDemo: () => Promise<void>;
  resetDemo: () => Promise<void>;
  connectDrive: (copyDemo?: boolean) => Promise<void>;
  openShared: (fileId?: string) => Promise<void>;
  signOut: () => Promise<void>;
  switchAccount: (accountId: string, pin: string) => string | null;
  setForceOffline: (value: boolean) => Promise<void>;
  setGoogle: (config: GoogleConfig) => Promise<void>;
  saveClient: (input: ClientInput) => Promise<void>;
  deleteClient: (id: string) => Promise<void>;
  saveField: (input: FieldInput) => Promise<void>;
  deleteField: (id: string) => Promise<void>;
  saveBooking: (input: BookingInput) => Promise<void>;
  setBookingStatus: (id: string, status: BookingStatus) => Promise<void>;
  saveMachine: (input: MachineInput) => Promise<void>;
  deleteMachine: (id: string) => Promise<void>;
  saveRecord: (input: RecordInput) => Promise<void>;
  saveAccount: (input: Omit<Account, "updatedAt" | "id"> & { id?: string }) => Promise<void>;
  renameFarm: (name: string) => Promise<void>;
  syncNow: () => Promise<void>;
  shareWith: (email: string, role: "reader" | "writer") => Promise<void>;
  addPhotos: (files: FileList | null) => Promise<PhotoRef[]>;
  exportJson: () => void;
  exportCsv: () => void;
  importJson: (text: string) => Promise<void>;
}

const FarmContext = createContext<FarmContextValue | null>(null);

function actorOf(data: FarmData, session: SessionState): Actor {
  const account = currentAccount(data, session.accountId);
  if (!account) throw new FarmError("找不到目前的身分");
  return { name: account.name, role: account.role };
}

function downloadText(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function FarmProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<FarmData | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [google, setGoogleState] = useState<GoogleConfig>({ clientId: "", apiKey: "" });
  const [stack, setStack] = useState<Screen[]>([{ name: "gate" }]);
  const stackRef = useRef<Screen[]>([{ name: "gate" }]);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [photoVersion, setPhotoVersion] = useState(0);
  const dataRef = useRef<FarmData | null>(null);
  const sessionRef = useRef<SessionState | null>(null);
  const googleRef = useRef(google);
  const tokenRef = useRef("");
  const urlsRef = useRef<Record<string, string>>({});
  const toastTimer = useRef<number | null>(null);
  const pushTimer = useRef<number | null>(null);
  const syncGen = useRef(0);

  dataRef.current = data;
  function navigate(next: Screen[], mode: "push" | "replace") {
    stackRef.current = next;
    setStack(next);
    const payload = { stack: next };
    if (mode === "push") history.pushState(payload, "");
    else history.replaceState(payload, "");
  }
  sessionRef.current = session;
  googleRef.current = google;

  function notify(message: string) {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }

  async function updateSession(next: SessionState | null) {
    sessionRef.current = next;
    setSession(next);
    await saveSession(next);
  }

  async function rememberPhoto(id: string, blob: Blob, name: string) {
    await savePhoto({ id, name, blob });
    if (urlsRef.current[id]) URL.revokeObjectURL(urlsRef.current[id]);
    urlsRef.current[id] = URL.createObjectURL(blob);
    setPhotoVersion((version) => version + 1);
  }

  async function hydratePhotos(farm: FarmData, token = "") {
    const refs = new Map<string, PhotoRef>();
    for (const field of farm.fields) for (const photo of field.photos) refs.set(photo.id, photo);
    for (const record of farm.records) for (const photo of record.photos) refs.set(photo.id, photo);
    for (const id of photoIds(farm)) {
      if (urlsRef.current[id]) continue;
      const local = await loadPhoto(id);
      if (local) {
        urlsRef.current[id] = URL.createObjectURL(local.blob);
        continue;
      }
      const remote = refs.get(id);
      if (token && remote?.driveFileId) {
        try {
          const blob = await downloadPhoto(token, remote.driveFileId);
          await savePhoto({ id, name: remote.name, blob });
          urlsRef.current[id] = URL.createObjectURL(blob);
        } catch {
          // The photo can be fetched again on the next sync.
        }
      }
    }
    setPhotoVersion((version) => version + 1);
  }

  async function attachPhotos(token: string, folderId: string, farm: FarmData): Promise<FarmData> {
    const next = structuredClone(farm);
    const refs = [...next.fields.flatMap((field) => field.photos), ...next.records.flatMap((record) => record.photos)];
    for (const ref of refs) {
      if (ref.driveFileId) continue;
      const stored = await loadPhoto(ref.id);
      if (!stored) continue;
      ref.driveFileId = await uploadPhoto(token, folderId, `${ref.id}.jpg`, stored.blob);
    }
    return next;
  }

  async function pushToDrive() {
    const current = sessionRef.current;
    const token = tokenRef.current;
    const snapshot = dataRef.current;
    if (!current?.drive || !token || !snapshot || current.mode !== "drive") return;
    if (current.forceOffline || !navigator.onLine) {
      await updateSession({ ...current, dirty: true });
      return;
    }
    const gen = ++syncGen.current;
    try {
      setBusy("正在寫入雲端硬碟…");
      const withPhotos = await attachPhotos(token, current.drive.folderId, snapshot);
      if (syncGen.current !== gen) return;
      const payload = withSyncCleared(withPhotos, actorOf(withPhotos, current));
      await uploadFarm(token, current.drive.fileId, payload);
      if (syncGen.current !== gen) return;
      const latest = dataRef.current;
      const during = latest && latest.updatedAt > snapshot.updatedAt ? mergeFarm(latest, payload) : payload;
      dataRef.current = during;
      setData(during);
      await saveFarm("drive", during);
      await updateSession({ ...sessionRef.current!, dirty: false, lastSyncedAt: new Date().toISOString() });
      notify("已寫入你的 Google 雲端硬碟");
      if (during.updatedAt !== payload.updatedAt || (latest && latest.updatedAt > snapshot.updatedAt)) schedulePush();
    } catch (error) {
      await updateSession({ ...sessionRef.current!, dirty: true });
      notify(error instanceof Error ? error.message : "同步失敗");
    } finally {
      if (syncGen.current === gen) setBusy(null);
    }
  }

  function schedulePush() {
    if (pushTimer.current) window.clearTimeout(pushTimer.current);
    pushTimer.current = window.setTimeout(() => {
      void pushToDrive();
    }, 700);
  }

  async function commit(next: FarmData) {
    const current = sessionRef.current;
    if (!current) throw new FarmError("尚未進入農班");
    dataRef.current = next;
    setData(next);
    await saveFarm(current.mode, next);
    if (current.mode !== "drive") return;
    const offlineNow = current.forceOffline || !navigator.onLine || !tokenRef.current;
    if (offlineNow) {
      await updateSession({ ...current, dirty: true });
      return;
    }
    schedulePush();
  }

  async function apply(mutator: (farm: FarmData, actor: Actor) => FarmData) {
    const farm = dataRef.current;
    const current = sessionRef.current;
    if (!farm || !current) throw new FarmError("尚未載入資料");
    await commit(mutator(farm, actorOf(farm, current)));
  }

  useEffect(() => {
    let cancel = false;
    void (async () => {
      try {
        const [storedSession, storedGoogle] = await Promise.all([loadSession(), loadGoogleConfig()]);
        const envClient = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
        const envKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY ?? "";
        const config = {
          clientId: storedGoogle.clientId || envClient,
          apiKey: storedGoogle.apiKey || envKey,
        };
        if (!cancel) setGoogleState(config);
        googleRef.current = config;
        if (!storedSession) {
          if (!cancel) setReady(true);
          return;
        }
        const farm = await loadFarm(storedSession.mode);
        if (!farm) {
          if (!cancel) setReady(true);
          return;
        }
        if (cancel) return;
        sessionRef.current = storedSession;
        dataRef.current = farm;
        setSession(storedSession);
        setData(farm);
        navigate([{ name: "today" }], "replace");
        setReady(true);
        void hydratePhotos(farm);
      } catch (error) {
        if (!cancel) {
          setReady(true);
          notify(error instanceof Error ? error.message : "無法讀取這台裝置的資料");
        }
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    void navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` });
  }, []);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const next = (event.state as { stack?: Screen[] } | null)?.stack;
      if (!next?.length) return;
      stackRef.current = next;
      setStack(next);
    };
    window.addEventListener("popstate", onPop);
    if (!(history.state as { stack?: Screen[] } | null)?.stack) {
      history.replaceState({ stack: stackRef.current }, "");
    }
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const screen = stack[stack.length - 1] ?? { name: "gate" };
  const account = data && session ? currentAccount(data, session.accountId) : null;
  const offline = !online || Boolean(session?.forceOffline);
  const pendingCount = data?.records.filter((record) => record.pendingSync).length ?? 0;

  const value = useMemo<FarmContextValue>(() => {
    void photoVersion;
    return {
      ready,
      data,
      session,
      account,
      offline,
      online,
      busy,
      toast,
      google,
      screen,
      canGoBack: stack.length > 1,
      pendingCount,
      photoUrl: (id) => urlsRef.current[id],
      go: (next) => navigate([next], "push"),
      push: (next) => navigate([...stackRef.current, next], "push"),
      back: () => {
        if (stackRef.current.length > 1) history.back();
      },
      notify,
      enterDemo: async () => {
        const farm = (await loadFarm("demo")) ?? buildSeed();
        const nextSession: SessionState = { mode: "demo", accountId: "acc-owner", dirty: false, forceOffline: false };
        await saveFarm("demo", farm);
        await updateSession(nextSession);
        dataRef.current = farm;
        setData(farm);
        navigate([{ name: "today" }], "replace");
        void hydratePhotos(farm);
      },
      resetDemo: async () => {
        const farm = buildSeed();
        await saveFarm("demo", farm);
        dataRef.current = farm;
        setData(farm);
        const current = sessionRef.current;
        if (current) await updateSession({ ...current, accountId: "acc-owner", dirty: false });
        notify("已重設示範農班");
        void hydratePhotos(farm);
      },
      connectDrive: async (copyDemo = false) => {
        setBusy("正在連結 Google…");
        try {
          const token = await requestDriveToken(googleRef.current.clientId);
          tokenRef.current = token;
          const demo = copyDemo ? dataRef.current : null;
          const initial = demo ?? (await loadFarm("drive")) ?? emptyFarm();
          const result = await findOrCreateFarm(token, initial);
          let farm = result.data;
          if (copyDemo && demo) {
            farm = result.created ? demo : mergeFarm(demo, result.data);
            if (!result.created) await uploadFarm(token, result.fileId, farm);
          } else if (!result.created) {
            const local = await loadFarm("drive");
            if (local?.records.some((record) => record.pendingSync) || local?.updatedAt && local.updatedAt > result.data.updatedAt) {
              if (local) {
                farm = mergeFarm(local, result.data);
                await uploadFarm(token, result.fileId, farm);
              }
            }
          }
          const owner = farm.accounts.find((item) => item.role === "owner") ?? farm.accounts[0];
          const nextSession: SessionState = {
            mode: "drive",
            accountId: owner?.id ?? "acc-owner",
            drive: { folderId: result.folderId, fileId: result.fileId },
            dirty: false,
            forceOffline: false,
            lastSyncedAt: new Date().toISOString(),
          };
          await saveFarm("drive", farm);
          await updateSession(nextSession);
          dataRef.current = farm;
          setData(farm);
          navigate([{ name: "today" }], "replace");
          notify(result.created ? "已在你的雲端硬碟建立「稻田農務預約」資料夾" : "已開啟雲端硬碟裡的農班資料");
          void hydratePhotos(farm, token);
        } finally {
          setBusy(null);
        }
      },
      openShared: async (fileId) => {
        setBusy("正在開啟共用檔案…");
        try {
          const token = tokenRef.current || (await requestDriveToken(googleRef.current.clientId));
          tokenRef.current = token;
          let id = fileId?.trim() ?? "";
          if (!id) {
            const picked = await openDrivePicker(token, googleRef.current.apiKey);
            if (!picked) return;
            id = picked.id;
          }
          const farm = await downloadFarm(token, id);
          const folderId = await fileParents(token, id);
          const owner = farm.accounts.find((item) => item.role === "owner") ?? farm.accounts[0];
          const nextSession: SessionState = {
            mode: "drive",
            accountId: owner?.id ?? "acc-owner",
            drive: { folderId, fileId: id },
            dirty: false,
            forceOffline: sessionRef.current?.forceOffline ?? false,
            lastSyncedAt: new Date().toISOString(),
          };
          await saveFarm("drive", farm);
          await updateSession(nextSession);
          dataRef.current = farm;
          setData(farm);
          navigate([{ name: "today" }], "replace");
          notify("已開啟共用的農場資料。請用 PIN 切換你的身分。");
          void hydratePhotos(farm, token);
        } finally {
          setBusy(null);
        }
      },
      signOut: async () => {
        tokenRef.current = "";
        await updateSession(null);
        dataRef.current = null;
        setData(null);
        navigate([{ name: "gate" }], "replace");
      },
      switchAccount: (accountId, pin) => {
        const farm = dataRef.current;
        const current = sessionRef.current;
        if (!farm || !current) return "尚未載入資料";
        const next = farm.accounts.find((item) => item.id === accountId);
        if (!next) return "找不到這個人";
        if (next.pin !== pin.trim()) return "PIN 不對";
        void updateSession({ ...current, accountId });
        navigate([{ name: "today" }], "replace");
        notify(`現在是${next.name}（${next.role === "owner" ? "老闆" : next.role === "operator" ? "操作員" : "案主"}）`);
        return null;
      },
      setForceOffline: async (value) => {
        const current = sessionRef.current;
        if (!current) return;
        await updateSession({ ...current, forceOffline: value });
        notify(value ? "已模擬沒有網路" : "已恢復連線狀態");
      },
      setGoogle: async (config) => {
        setGoogleState(config);
        googleRef.current = config;
        await saveGoogleConfig(config);
      },
      saveClient: (input) => apply((farm, actor) => saveClientData(farm, input, actor)),
      deleteClient: (id) => apply((farm, actor) => deleteClientData(farm, id, actor)),
      saveField: (input) => apply((farm, actor) => saveFieldData(farm, input, actor)),
      deleteField: (id) => apply((farm, actor) => deleteFieldData(farm, id, actor)),
      saveBooking: (input) => apply((farm, actor) => saveBookingData(farm, input, actor)),
      setBookingStatus: (id, status) => apply((farm, actor) => setBookingStatusData(farm, id, status, actor)),
      saveMachine: (input) => apply((farm, actor) => saveMachineData(farm, input, actor)),
      deleteMachine: (id) => apply((farm, actor) => deleteMachineData(farm, id, actor)),
      saveRecord: async (input) => {
        const current = sessionRef.current;
        const offlineNow = !navigator.onLine || Boolean(current?.forceOffline) || (current?.mode === "drive" && !tokenRef.current);
        await apply((farm, actor) => saveRecordData(farm, input, actor, offlineNow));
        if (offlineNow) notify("已存在這台裝置，連線後再同步");
      },
      saveAccount: (input) => apply((farm, actor) => saveAccountData(farm, input, actor)),
      renameFarm: (name) => apply((farm, actor) => renameFarmData(farm, name, actor)),
      syncNow: async () => {
        const farm = dataRef.current;
        const current = sessionRef.current;
        if (!farm || !current) return;
        if (current.mode === "demo") {
          const payload = withSyncCleared(farm, actorOf(farm, current));
          await commit(payload);
          notify("已寫回這台裝置。示範模式不會上傳 Google。");
          return;
        }
        if (!tokenRef.current) {
          const token = await requestDriveToken(googleRef.current.clientId);
          tokenRef.current = token;
        }
        await pushToDrive();
      },
      shareWith: async (email, role) => {
        const current = sessionRef.current;
        const farm = dataRef.current;
        if (!current?.drive || !farm) throw new FarmError("請先連結雲端硬碟");
        if (!email.includes("@")) throw new FarmError("請填 Gmail");
        const token = tokenRef.current || (await requestDriveToken(googleRef.current.clientId));
        tokenRef.current = token;
        setBusy("正在共用…");
        try {
          await shareFile(token, current.drive.fileId, email, role);
          if (current.drive.folderId) await shareFile(token, current.drive.folderId, email, role);
          const label = role === "writer" ? "可編輯" : "只能看";
          await apply((currentFarm, actor) => appendHistory(currentFarm, actor, `共用給 ${email}（${label}）`, "share"));
          notify(`已共用給 ${email}`);
        } finally {
          setBusy(null);
        }
      },
      addPhotos: async (files) => {
        if (!files?.length) return [];
        const refs: PhotoRef[] = [];
        for (const file of [...files]) {
          const blob = await compressImage(file);
          const id = uid("pic");
          const name = file.name || `${id}.jpg`;
          await rememberPhoto(id, blob, name);
          refs.push({ id, name });
        }
        return refs;
      },
      exportJson: () => {
        const farm = dataRef.current;
        if (!farm) return;
        downloadText("farm-data.json", JSON.stringify(farm, null, 2), "application/json");
      },
      exportCsv: () => {
        const farm = dataRef.current;
        if (!farm) return;
        downloadText("bookings.csv", bookingsCsv(farm), "text/csv;charset=utf-8");
      },
      importJson: async (text) => {
        const parsed = parseFarmData(JSON.parse(text) as unknown);
        const current = sessionRef.current;
        const farm = dataRef.current;
        if (!current || !farm) throw new FarmError("尚未進入農班");
        const next = appendHistory(parsed, actorOf(farm, current), "匯入 JSON 資料");
        await commit(next);
        notify("已匯入資料");
      },
    };
    // The context value closes over the latest state. Photo URLs live in a ref and bump photoVersion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data, session, account, offline, online, busy, toast, google, screen, stack.length, pendingCount, photoVersion]);

  return <FarmContext.Provider value={value}>{children}</FarmContext.Provider>;
}

export function useFarm(): FarmContextValue {
  const value = useContext(FarmContext);
  if (!value) throw new Error("FarmProvider 沒有包住畫面");
  return value;
}
