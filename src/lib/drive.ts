import { parseFarmData } from "./merge";
import type { FarmData } from "./types";

export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const FOLDER_NAME = "稻田農務預約";
export const DATA_FILE_NAME = "farm-data.json";
export const MISSING_CLIENT_MESSAGE =
  "尚未設定 Google OAuth 用戶端 ID，所以現在不能連雲端硬碟。示範農班不受影響。可把用戶端 ID 貼在這個畫面。正式網址要加進 Google 的「已授權的 JavaScript 來源」，只填 https:// 開頭的網域，不要加路徑。";

function withOriginHint(message: string): string {
  if (/origin|referrer|unauthorized|idpiframe|access_denied/i.test(message)) {
    return `${message}。請把這個網站的網址（含 https://，不含路徑）加到 OAuth 用戶端的「已授權的 JavaScript 來源」。示範農班仍可使用。`;
  }
  return message;
}

export class DriveError extends Error {
  status: number;
  detail: string;

  constructor(message: string, status: number, detail: string) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

interface TokenResponse {
  access_token?: string;
  error?: string;
}

interface TokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

interface PickerDocument {
  id: string;
  name: string;
}

interface DriveFile {
  id: string;
  name?: string;
  parents?: string[];
}

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: TokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => TokenClient;
        };
      };
      picker?: {
        ViewId: { DOCS: string };
        DocsView: new (viewId: string) => {
          setMimeTypes: (types: string) => DrivePickerView;
          setIncludeFolders: (value: boolean) => DrivePickerView;
        };
        PickerBuilder: new () => DrivePickerBuilder;
        Action: { PICKED: string; CANCEL: string };
      };
    };
    gapi?: {
      load: (api: string, options: { callback: () => void; onerror?: () => void }) => void;
    };
  }
}

interface DrivePickerView {
  setMimeTypes: (types: string) => DrivePickerView;
  setIncludeFolders: (value: boolean) => DrivePickerView;
}

interface DrivePickerBuilder {
  setOAuthToken: (token: string) => DrivePickerBuilder;
  setDeveloperKey: (key: string) => DrivePickerBuilder;
  setTitle: (title: string) => DrivePickerBuilder;
  addView: (view: DrivePickerView) => DrivePickerBuilder;
  setCallback: (callback: (data: { action: string; docs?: PickerDocument[] }) => void) => DrivePickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
}

function loadScript(src: string): Promise<void> {
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new DriveError("無法載入 Google 程式", 0, src));
    document.head.appendChild(script);
  });
}

export async function requestDriveToken(clientId: string): Promise<string> {
  if (!clientId.trim()) throw new DriveError(MISSING_CLIENT_MESSAGE, 0, "");
  await loadScript("https://accounts.google.com/gsi/client");
  if (!window.google?.accounts?.oauth2) {
    throw new DriveError("Google 登入程式沒有載入。示範農班不受影響。", 0, "");
  }
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.access_token) resolve(response.access_token);
        else reject(new DriveError(withOriginHint("Google 沒有核發權杖"), 401, response.error ?? ""));
      },
      error_callback: (error) => {
        if (error.type === "popup_closed") reject(new DriveError("已取消 Google 登入", 0, ""));
        else reject(new DriveError(withOriginHint(error.message || "Google 登入失敗"), 0, error.type ?? ""));
      },
    });
    client.requestAccessToken({ prompt: "" });
  });
}

async function driveFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    throw new DriveError("現在連不上 Google，資料先留在這台裝置。", 0, message);
  }
}

async function assertOk(response: Response): Promise<void> {
  if (response.ok) return;
  const detail = await response.text();
  if (response.status === 401) throw new DriveError("Google 登入已過期，請重新連結。", 401, detail);
  if (response.status === 403) {
    throw new DriveError("雲端硬碟拒絕存取。drive.file 只能讀寫這個 App 建立的檔案，或你用選擇器開過的檔案。", 403, detail);
  }
  if (response.status === 404) {
    throw new DriveError("找不到檔案。請確認已共用，並用選擇器開啟 farm-data.json。", 404, detail);
  }
  throw new DriveError(`雲端硬碟錯誤（${response.status}）`, response.status, detail);
}

async function listFiles(token: string, query: string): Promise<DriveFile[]> {
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name,parents)");
  url.searchParams.set("spaces", "drive");
  url.searchParams.set("pageSize", "10");
  const response = await driveFetch(token, url.toString());
  await assertOk(response);
  const json = (await response.json()) as { files?: DriveFile[] };
  return json.files ?? [];
}

async function findOrCreateFolder(token: string): Promise<string> {
  const query = `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false and appProperties has { key='riceOps' and value='v1' }`;
  const found = await listFiles(token, query);
  if (found[0]) return found[0].id;
  const response = await driveFetch(token, "https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
      appProperties: { riceOps: "v1" },
    }),
  });
  await assertOk(response);
  const json = (await response.json()) as DriveFile;
  return json.id;
}

export async function downloadFarm(token: string, fileId: string): Promise<FarmData> {
  const response = await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
  await assertOk(response);
  return parseFarmData(await response.json());
}

async function uploadNew(token: string, folderId: string, data: FarmData): Promise<string> {
  const boundary = `riceops${crypto.randomUUID()}`;
  const metadata = {
    name: DATA_FILE_NAME,
    mimeType: "application/json",
    parents: [folderId],
    appProperties: { riceOps: "v1" },
  };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(data)}\r\n` +
    `--${boundary}--`;
  const response = await driveFetch(token, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  await assertOk(response);
  const json = (await response.json()) as DriveFile;
  return json.id;
}

export async function uploadFarm(token: string, fileId: string, data: FarmData): Promise<void> {
  const response = await driveFetch(
    token,
    `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );
  await assertOk(response);
}

export async function findOrCreateFarm(
  token: string,
  initial: FarmData,
): Promise<{ folderId: string; fileId: string; data: FarmData; created: boolean }> {
  const folderId = await findOrCreateFolder(token);
  const query = `name='${DATA_FILE_NAME}' and '${folderId}' in parents and trashed=false`;
  const existing = await listFiles(token, query);
  if (existing[0]) {
    const data = await downloadFarm(token, existing[0].id);
    return { folderId, fileId: existing[0].id, data, created: false };
  }
  const fileId = await uploadNew(token, folderId, initial);
  return { folderId, fileId, data: initial, created: true };
}

export async function fileParents(token: string, fileId: string): Promise<string> {
  const response = await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,parents`);
  await assertOk(response);
  const json = (await response.json()) as DriveFile;
  return json.parents?.[0] ?? "";
}

export async function shareFile(
  token: string,
  fileId: string,
  email: string,
  role: "reader" | "writer",
): Promise<void> {
  const response = await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}/permissions?sendNotificationEmail=true`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, type: "user", emailAddress: email.trim() }),
  });
  await assertOk(response);
}

export async function uploadPhoto(token: string, folderId: string, name: string, blob: Blob): Promise<string> {
  const boundary = `ricephoto${crypto.randomUUID()}`;
  const metadata = { name, mimeType: blob.type || "image/jpeg", parents: folderId ? [folderId] : undefined };
  const header = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: ${blob.type || "image/jpeg"}\r\n\r\n`;
  const footer = `\r\n--${boundary}--`;
  const body = new Blob([header, blob, footer]);
  const response = await driveFetch(token, "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  await assertOk(response);
  const json = (await response.json()) as DriveFile;
  return json.id;
}

export async function downloadPhoto(token: string, fileId: string): Promise<Blob> {
  const response = await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`);
  await assertOk(response);
  return response.blob();
}

export async function openDrivePicker(token: string, apiKey: string): Promise<PickerDocument | null> {
  if (!apiKey.trim()) throw new DriveError("開啟選擇器需要 Google API 金鑰", 0, "");
  await loadScript("https://apis.google.com/js/api.js");
  if (!window.gapi) throw new DriveError("無法載入 Google Picker", 0, "");
  await new Promise<void>((resolve, reject) => {
    window.gapi!.load("picker", {
      callback: () => resolve(),
      onerror: () => reject(new DriveError("無法載入 Google Picker", 0, "")),
    });
  });
  const pickerApi = window.google?.picker;
  if (!pickerApi) throw new DriveError("Google Picker 沒有載入", 0, "");
  return new Promise((resolve) => {
    const view = new pickerApi.DocsView(pickerApi.ViewId.DOCS)
      .setMimeTypes("application/json")
      .setIncludeFolders(true);
    const picker = new pickerApi.PickerBuilder()
      .setOAuthToken(token)
      .setDeveloperKey(apiKey.trim())
      .setTitle("選擇 farm-data.json")
      .addView(view)
      .setCallback((data) => {
        if (data.action === pickerApi.Action.PICKED && data.docs?.[0]) resolve(data.docs[0]);
        if (data.action === pickerApi.Action.CANCEL) resolve(null);
      })
      .build();
    picker.setVisible(true);
  });
}
