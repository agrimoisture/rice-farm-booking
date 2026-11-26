"use client";

import { AreaInput, EmptyState, FieldBlock, OauthNote, PrimaryButton, QuietButton, SelectInput, TextInput } from "@/components/bits";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useFarm } from "@/components/farm-context";
import { formatDateTime } from "@/lib/dates";
import { OPERATIONS, OPERATION_ORDER, ROLE_LABEL } from "@/lib/operations";
import { can } from "@/lib/permissions";
import type { OperationType, Role } from "@/lib/types";
import { clientName, visibleClients, visibleHistory } from "@/lib/view";
import { useState } from "react";

const ACTION_LABEL = {
  create: "新增",
  update: "修改",
  delete: "刪除",
  lock: "鎖定",
  unlock: "解鎖",
  confirm: "確認",
  sync: "同步",
  share: "共用",
};

export function MoreScreen() {
  const farm = useFarm();
  const items: { label: string; body: string; screen: "clients" | "schedule" | "machines" | "history" | "settings" }[] = [
    { label: "案主", body: "姓名、電話，以及案主只能看自己的田。", screen: "clients" },
    { label: "行程總表", body: "一週的產能、台數和搶機。", screen: "schedule" },
    { label: "機具產能", body: "每種作業有幾台、一天做幾公頃。", screen: "machines" },
    { label: "修改紀錄", body: "誰在什麼時候改了預約或鎖定。", screen: "history" },
    { label: "設定", body: "雲端硬碟、人員 PIN、匯出。", screen: "settings" },
  ];
  return (
    <div className="grid gap-2">
      {items.map((item) => (
        <button key={item.screen} type="button" onClick={() => farm.push({ name: item.screen })} className="rounded-2xl bg-card p-4 text-left ring-1 ring-foreground/10">
          <p className="font-medium">{item.label}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.body}</p>
        </button>
      ))}
    </div>
  );
}

export function ClientsScreen() {
  const farm = useFarm();
  if (!farm.data || !farm.account) return null;
  const clients = visibleClients(farm.data, farm.account);
  return (
    <div className="grid gap-3">
      {can(farm.account.role, "manageFarm") ? <PrimaryButton onClick={() => farm.push({ name: "client" })}>新增案主</PrimaryButton> : null}
      {clients.length === 0 ? <EmptyState title="還沒有案主" body="先建案主，再把田區掛在他名下。" /> : null}
      {clients.map((client) => (
        <button key={client.id} type="button" onClick={() => farm.push({ name: "client", id: client.id })} className="rounded-2xl bg-card p-3 text-left ring-1 ring-foreground/10">
          <p className="font-medium">{client.name}</p>
          <p className="text-sm text-muted-foreground">{client.phone || "未填電話"}</p>
          <p className="text-sm text-muted-foreground">{farm.data!.fields.filter((field) => field.clientId === client.id).length} 塊田</p>
        </button>
      ))}
    </div>
  );
}

export function ClientFormScreen({ id }: { id?: string }) {
  const farm = useFarm();
  const existing = farm.data?.clients.find((client) => client.id === id);
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [error, setError] = useState("");
  if (!farm.account) return null;
  const readOnly = !can(farm.account.role, "manageFarm");
  return (
    <div className="grid gap-4">
      <FieldBlock label="姓名">
        <TextInput disabled={readOnly} value={name} onChange={(event) => setName(event.target.value)} />
      </FieldBlock>
      <FieldBlock label="電話">
        <TextInput disabled={readOnly} value={phone} onChange={(event) => setPhone(event.target.value)} />
      </FieldBlock>
      <FieldBlock label="備註">
        <AreaInput disabled={readOnly} value={note} onChange={(event) => setNote(event.target.value)} />
      </FieldBlock>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {!readOnly ? (
        <PrimaryButton
          onClick={() => {
            void farm.saveClient({ id: existing?.id, name, phone, note }).then(() => {
              farm.notify("已儲存案主");
              farm.back();
            }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "儲存失敗"));
          }}
        >
          儲存
        </PrimaryButton>
      ) : null}
      {existing && !readOnly ? (
        <QuietButton
          className="text-destructive"
          onClick={() => {
            void farm.deleteClient(existing.id).then(() => {
              farm.notify("已刪除案主");
              farm.back();
            }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "無法刪除"));
          }}
        >
          刪除案主
        </QuietButton>
      ) : null}
    </div>
  );
}

export function MachinesScreen() {
  const farm = useFarm();
  const [name, setName] = useState("");
  const [operation, setOperation] = useState<OperationType>("transplant");
  const [count, setCount] = useState("1");
  const [capacity, setCapacity] = useState("1.5");
  const [error, setError] = useState("");
  if (!farm.data || !farm.account) return null;
  const editable = can(farm.account.role, "manageMachines");
  return (
    <div className="grid gap-4">
      <p className="text-sm leading-relaxed text-muted-foreground">同一種作業的台數加總，就是那天同時能派出的機具。日產能是台數乘上每台每天的公頃。</p>
      {farm.data.machines.map((machine) => (
        <MachineRow key={machine.id} id={machine.id} />
      ))}
      {editable ? (
        <form
          className="grid gap-3 rounded-2xl bg-card p-3 ring-1 ring-foreground/10"
          onSubmit={(event) => {
            event.preventDefault();
            void farm
              .saveMachine({ operationType: operation, name, count: Number(count), dailyCapacityHaEach: Number(capacity) })
              .then(() => {
                setName("");
                farm.notify("已新增機具");
              })
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "無法新增"));
          }}
        >
          <p className="font-medium">新增一組</p>
          <FieldBlock label="名稱">
            <TextInput value={name} onChange={(event) => setName(event.target.value)} />
          </FieldBlock>
          <FieldBlock label="作業">
            <SelectInput value={operation} onChange={(event) => setOperation(event.target.value as OperationType)}>
              {OPERATION_ORDER.map((item) => (
                <option key={item} value={item}>
                  {OPERATIONS[item].label}
                </option>
              ))}
            </SelectInput>
          </FieldBlock>
          <div className="grid grid-cols-2 gap-2">
            <FieldBlock label="台數">
              <TextInput inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} />
            </FieldBlock>
            <FieldBlock label="每台每日公頃">
              <TextInput inputMode="decimal" value={capacity} onChange={(event) => setCapacity(event.target.value)} />
            </FieldBlock>
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <PrimaryButton type="submit">新增</PrimaryButton>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">只有老闆可以改機具。</p>
      )}
    </div>
  );
}

function MachineRow({ id }: { id: string }) {
  const farm = useFarm();
  const machine = farm.data?.machines.find((item) => item.id === id);
  const [count, setCount] = useState(machine ? String(machine.count) : "1");
  const [capacity, setCapacity] = useState(machine ? String(machine.dailyCapacityHaEach) : "1");
  const [error, setError] = useState("");
  if (!machine || !farm.account || !farm.data) return null;
  const editable = can(farm.account.role, "manageMachines");
  const daily = machine.count * machine.dailyCapacityHaEach;
  return (
    <article className="grid gap-2 rounded-2xl bg-card p-3 ring-1 ring-foreground/10">
      <p className="font-medium">
        {machine.name}
        <span className="ml-2 text-sm font-normal text-muted-foreground">{OPERATIONS[machine.operationType].label}</span>
      </p>
      <p className="text-sm text-muted-foreground">目前一天約 {daily} 公頃</p>
      <div className="grid grid-cols-2 gap-2">
        <FieldBlock label="台數">
          <TextInput disabled={!editable} inputMode="numeric" value={count} onChange={(event) => setCount(event.target.value)} />
        </FieldBlock>
        <FieldBlock label="每台每日公頃">
          <TextInput disabled={!editable} inputMode="decimal" value={capacity} onChange={(event) => setCapacity(event.target.value)} />
        </FieldBlock>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {editable ? (
        <div className="grid grid-cols-2 gap-2">
          <PrimaryButton
            onClick={() => {
              void farm
                .saveMachine({
                  id: machine.id,
                  name: machine.name,
                  operationType: machine.operationType,
                  count: Number(count),
                  dailyCapacityHaEach: Number(capacity),
                })
                .then(() => farm.notify("已更新機具"))
                .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "無法儲存"));
            }}
          >
            儲存
          </PrimaryButton>
          <QuietButton
            onClick={() => {
              void farm.deleteMachine(machine.id).then(() => farm.notify("已刪除機具")).catch((caught: unknown) => {
                setError(caught instanceof Error ? caught.message : "無法刪除");
              });
            }}
          >
            刪除
          </QuietButton>
        </div>
      ) : null}
    </article>
  );
}

export function HistoryScreen() {
  const farm = useFarm();
  if (!farm.data || !farm.account) return null;
  const entries = visibleHistory(farm.data, farm.account);
  if (entries.length === 0) return <EmptyState title="還沒有修改紀錄" body="之後的新增、鎖定、解除鎖定都會留在這裡。" />;
  return (
    <ol className="grid gap-2">
      {entries.map((entry) => (
        <li key={entry.id} className="rounded-2xl bg-card p-3 ring-1 ring-foreground/10">
          <p className="text-xs text-muted-foreground">
            {formatDateTime(entry.at)}・{entry.actor}・{ACTION_LABEL[entry.action]}
          </p>
          <p className="mt-1 text-sm leading-relaxed">{entry.summary}</p>
        </li>
      ))}
    </ol>
  );
}

export function SettingsScreen() {
  const farm = useFarm();
  const [farmName, setFarmName] = useState(farm.data?.farmName ?? "");
  const [clientId, setClientId] = useState(farm.google.clientId);
  const [apiKey, setApiKey] = useState(farm.google.apiKey);
  const [email, setEmail] = useState("");
  const [shareRole, setShareRole] = useState<"reader" | "writer">("writer");
  const [fileId, setFileId] = useState("");
  const [personName, setPersonName] = useState("");
  const [personRole, setPersonRole] = useState<Role>("operator");
  const [personPin, setPersonPin] = useState("");
  const [personClient, setPersonClient] = useState(farm.data?.clients[0]?.id ?? "");
  const [error, setError] = useState("");
  const [confirmUpload, setConfirmUpload] = useState(false);
  if (!farm.data || !farm.account || !farm.session) return null;
  const owner = can(farm.account.role, "manageFarm");
  const clientView = farm.account.role === "client";

  return (
    <div className="grid gap-5">
      {clientView ? (
        <section className="rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="font-medium">你看到的範圍</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            案主只看得到自己的田、預約和完工紀錄，不能改行程。這台裝置若已載入整份資料，畫面會濾掉別人的；真正的檔案權限仍要靠雲端硬碟共用「只能看」。
          </p>
        </section>
      ) : null}
      {owner ? (
        <section className="grid gap-3">
          <FieldBlock label="農班名稱">
            <TextInput value={farmName} onChange={(event) => setFarmName(event.target.value)} />
          </FieldBlock>
          <PrimaryButton
            onClick={() => {
              void farm.renameFarm(farmName).then(() => farm.notify("已更新農班名稱")).catch((caught: unknown) => {
                setError(caught instanceof Error ? caught.message : "無法改名");
              });
            }}
          >
            儲存名稱
          </PrimaryButton>
        </section>
      ) : null}

      <section className="grid gap-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="font-medium">這台裝置</h2>
        <p className="text-sm text-muted-foreground">現在是{ROLE_LABEL[farm.account.role]} {farm.account.name}。右上角可以改 PIN 切換。</p>
        <label className="flex items-center justify-between gap-3 text-sm">
          模擬沒有網路
          <input
            type="checkbox"
            checked={farm.session.forceOffline}
            onChange={(event) => void farm.setForceOffline(event.target.checked)}
          />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">用來試離線回報。正式用時把手機切到飛航模式也可以，完工會先進這台裝置。</p>
      </section>

      {!clientView ? (
        <section className="grid gap-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
          <h2 className="font-medium">Google 雲端硬碟</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {farm.session.mode === "drive"
              ? `已連結。檔案 ${farm.session.drive?.fileId ?? ""}。${farm.session.lastSyncedAt ? `上次同步 ${formatDateTime(farm.session.lastSyncedAt)}。` : ""}`
              : "示範資料只在這台裝置。連結後會開啟你雲端硬碟裡的農班檔；沒有就建立資料夾「稻田農務預約」。"}
          </p>
          <FieldBlock label="OAuth 用戶端 ID">
            <TextInput value={clientId} onChange={(event) => setClientId(event.target.value)} placeholder="xxxx.apps.googleusercontent.com" />
          </FieldBlock>
          <FieldBlock label="API 金鑰（選擇器用）" hint="沒有金鑰時，請在同一台裝置用 PIN 切換操作員和案主。">
            <TextInput value={apiKey} onChange={(event) => setApiKey(event.target.value)} />
          </FieldBlock>
          <QuietButton onClick={() => void farm.setGoogle({ clientId: clientId.trim(), apiKey: apiKey.trim() }).then(() => farm.notify("已記住這台裝置的金鑰"))}>
            記住金鑰
          </QuietButton>
          <PrimaryButton
            onClick={() => {
              void farm.setGoogle({ clientId: clientId.trim(), apiKey: apiKey.trim() }).then(() => farm.connectDrive(false)).catch((caught: unknown) => {
                setError(caught instanceof Error ? caught.message : "連結失敗");
              });
            }}
          >
            {farm.session.mode === "drive" ? "重新連結" : "連結雲端硬碟"}
          </PrimaryButton>
          {farm.session.mode === "demo" ? <QuietButton onClick={() => setConfirmUpload(true)}>把目前資料合併進雲端</QuietButton> : null}
          <PrimaryButton onClick={() => void farm.syncNow().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "同步失敗"))}>
            立即同步
          </PrimaryButton>
          {owner && farm.session.mode === "drive" ? (
            <div className="grid gap-2 border-t pt-3">
              <p className="text-sm font-medium">共用給其他 Google 帳號</p>
              <TextInput value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@gmail.com" />
              <SelectInput value={shareRole} onChange={(event) => setShareRole(event.target.value as "reader" | "writer")}>
                <option value="writer">操作員：可編輯</option>
                <option value="reader">案主：只能看</option>
              </SelectInput>
              <QuietButton
                onClick={() => {
                  void farm.shareWith(email, shareRole).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "共用失敗"));
                }}
              >
                共用農場檔案
              </QuietButton>
              <p className="text-xs leading-relaxed text-muted-foreground">
                對方會收到雲端硬碟信件。因為只用 drive.file，對方登入後還要用選擇器點一次 farm-data.json，這個 App 才讀得到。然後用人員 PIN 對上自己的身分。
              </p>
            </div>
          ) : null}
          <div className="grid gap-2 border-t pt-3">
            <p className="text-sm font-medium">開啟別人共用的檔案</p>
            <TextInput value={fileId} onChange={(event) => setFileId(event.target.value)} placeholder="檔案 ID，或留白改用選擇器" />
            <QuietButton
              onClick={() => {
                void farm.setGoogle({ clientId: clientId.trim(), apiKey: apiKey.trim() }).then(() => farm.openShared(fileId)).catch((caught: unknown) => {
                  setError(caught instanceof Error ? caught.message : "無法開啟");
                });
              }}
            >
              開啟共用檔
            </QuietButton>
          </div>
          <OauthNote />
        </section>
      ) : null}

      {owner ? (
        <section className="grid gap-3">
          <h2 className="font-medium">人員</h2>
          <ul className="grid gap-2">
            {farm.data.accounts.map((account) => (
              <li key={account.id} className="rounded-xl bg-card px-3 py-2 text-sm ring-1 ring-foreground/10">
                {ROLE_LABEL[account.role]}・{account.name}
                {account.role === "client" ? `・${clientName(farm.data!, account.clientId ?? "")}` : ""}
                {account.email ? `・${account.email}` : ""}
              </li>
            ))}
          </ul>
          <FieldBlock label="姓名">
            <TextInput value={personName} onChange={(event) => setPersonName(event.target.value)} />
          </FieldBlock>
          <FieldBlock label="身分">
            <SelectInput value={personRole} onChange={(event) => setPersonRole(event.target.value as Role)}>
              <option value="operator">操作員</option>
              <option value="client">案主</option>
              <option value="owner">老闆</option>
            </SelectInput>
          </FieldBlock>
          {personRole === "client" ? (
            <FieldBlock label="綁定案主">
              <SelectInput value={personClient} onChange={(event) => setPersonClient(event.target.value)}>
                {farm.data.clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </SelectInput>
            </FieldBlock>
          ) : null}
          <FieldBlock label="PIN" hint="4 位數字。這是這台裝置的切換密碼，不是 Google 密碼。">
            <TextInput inputMode="numeric" maxLength={4} value={personPin} onChange={(event) => setPersonPin(event.target.value)} />
          </FieldBlock>
          <QuietButton
            onClick={() => {
              void farm
                .saveAccount({ name: personName, role: personRole, pin: personPin, email: "", phone: "", clientId: personClient })
                .then(() => {
                  setPersonName("");
                  setPersonPin("");
                  farm.notify("已新增人員");
                })
                .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : "無法新增"));
            }}
          >
            新增人員
          </QuietButton>
        </section>
      ) : null}

      {!clientView ? (
        <section className="grid gap-2">
          <h2 className="font-medium">備份</h2>
          <div className="grid grid-cols-2 gap-2">
            <QuietButton onClick={farm.exportJson}>匯出 JSON</QuietButton>
            <QuietButton onClick={farm.exportCsv}>匯出行程 CSV</QuietButton>
          </div>
          {owner ? (
            <TextInput
              type="file"
              accept="application/json"
              className="h-auto py-2"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                void file.text().then((text) => farm.importJson(text)).catch((caught: unknown) => {
                  setError(caught instanceof Error ? caught.message : "匯入失敗");
                });
              }}
            />
          ) : null}
        </section>
      ) : null}

      {farm.session.mode === "demo" && owner ? (
        <QuietButton
          onClick={() => {
            void farm.resetDemo();
          }}
        >
          重設示範資料
        </QuietButton>
      ) : null}
      <QuietButton onClick={() => void farm.signOut()}>離開這個畫面</QuietButton>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <section className="grid gap-2 text-sm leading-relaxed text-muted-foreground">
        <h2 className="font-medium text-foreground">這版做不到的事</h2>
        <p>沒有請款、沒有 LINE 推播、沒有地圖、沒有氣象連線，也不代替農藥標籤。地號面積只是你自己填的參考。</p>
        <p>多人同時改同一份雲端檔，以較新的一筆為準。案主若只有「只能看」的共用權限，畫面就算切到老闆也寫不回雲端。</p>
        <p>加到主畫面後，正式版會快取畫面；開發模式（next dev）不快取，離線回報仍會進這台裝置。</p>
      </section>
      <Dialog open={confirmUpload} onOpenChange={setConfirmUpload}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>合併進雲端硬碟？</DialogTitle>
            <DialogDescription>
              若雲端已有農班檔，會和目前這份資料合併，同一筆以較新的為準。示範名單可能因此進到你的雲端硬碟。
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <QuietButton onClick={() => setConfirmUpload(false)}>取消</QuietButton>
            <PrimaryButton
              onClick={() => {
                setConfirmUpload(false);
                void farm.setGoogle({ clientId: clientId.trim(), apiKey: apiKey.trim() }).then(() => farm.connectDrive(true)).catch((caught: unknown) => {
                  setError(caught instanceof Error ? caught.message : "上傳失敗");
                });
              }}
            >
              合併上傳
            </PrimaryButton>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
