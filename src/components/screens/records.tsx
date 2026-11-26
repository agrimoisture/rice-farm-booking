"use client";

import { AreaInput, EmptyState, FieldBlock, OpBadge, PhotoGrid, PrimaryButton, SelectInput, TextInput } from "@/components/bits";
import { useFarm } from "@/components/farm-context";
import { formatDateTime, taipeiDateTimeLocal, taipeiLocalToIso } from "@/lib/dates";
import { OPERATIONS, OPERATION_ORDER } from "@/lib/operations";
import { can } from "@/lib/permissions";
import type { OperationType, PhotoRef } from "@/lib/types";
import { clientName, fieldLabel, visibleBookings, visibleFields, visibleRecords } from "@/lib/view";
import { useState } from "react";

export function RecordsScreen() {
  const farm = useFarm();
  if (!farm.data || !farm.account) return null;
  const records = visibleRecords(farm.data, farm.account).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  return (
    <div className="grid gap-3">
      <p className="text-sm leading-relaxed text-muted-foreground">
        人在田裡沒有網路也可以先記。照片和文字會留在這台裝置，連線後再同步到雲端硬碟。
      </p>
      {can(farm.account.role, "record") ? (
        <PrimaryButton onClick={() => farm.push({ name: "record" })}>新增完工回報</PrimaryButton>
      ) : null}
      {records.length === 0 ? (
        <EmptyState title="還沒有完工紀錄" body="做完就記一筆。灑藥要留下藥名、劑量和安全採收期。" />
      ) : (
        records.map((record) => (
          <button
            key={record.id}
            type="button"
            onClick={() => farm.push({ name: "record", id: record.id })}
            className="rounded-2xl bg-card p-3 text-left ring-1 ring-foreground/10"
          >
            <div className="flex items-center justify-between gap-2">
              <OpBadge operation={record.operationType} />
              {record.pendingSync ? <span className="rounded-full bg-[#f8efe8] px-2 py-0.5 text-xs text-[#7a341f]">待同步</span> : <span className="text-xs text-muted-foreground">已同步</span>}
            </div>
            <p className="mt-2 font-medium">
              {clientName(farm.data!, record.clientId)}・{fieldLabel(farm.data!, record.fieldId)}
            </p>
            <p className="text-sm text-muted-foreground">{formatDateTime(record.completedAt)}・{record.operatorName}</p>
            {record.spray ? (
              <p className="mt-1 text-sm">
                {record.spray.pesticideName}・{record.spray.dosage}・安全採收期 {record.spray.phiDays} 天
              </p>
            ) : null}
            {record.harvest ? (
              <p className="mt-1 text-sm">
                {record.harvest.weightKg} 公斤・含水率 {record.harvest.moisturePercent}%
              </p>
            ) : null}
          </button>
        ))
      )}
    </div>
  );
}

export function RecordFormScreen({ id, bookingId }: { id?: string; bookingId?: string }) {
  const farm = useFarm();
  const data = farm.data;
  const account = farm.account;
  const existing = data?.records.find((record) => record.id === id);
  const booking = data?.bookings.find((item) => item.id === (existing?.bookingId ?? bookingId));
  const fields = data && account ? visibleFields(data, account) : [];
  const [fieldId, setFieldId] = useState(existing?.fieldId ?? booking?.fieldId ?? fields[0]?.id ?? "");
  const field = data?.fields.find((item) => item.id === fieldId);
  const [operation, setOperation] = useState<OperationType>(existing?.operationType ?? booking?.operationType ?? "transplant");
  const [completedAt, setCompletedAt] = useState(
    existing ? taipeiDateTimeLocal(new Date(existing.completedAt)) : taipeiDateTimeLocal(),
  );
  const [operatorName, setOperatorName] = useState(existing?.operatorName ?? account?.name ?? "");
  const [note, setNote] = useState(existing?.note ?? "");
  const [photos, setPhotos] = useState<PhotoRef[]>(existing?.photos ?? []);
  const [pesticide, setPesticide] = useState(existing?.spray?.pesticideName ?? "");
  const [dosage, setDosage] = useState(existing?.spray?.dosage ?? "");
  const [phi, setPhi] = useState(existing?.spray ? String(existing.spray.phiDays) : "");
  const [weight, setWeight] = useState(existing?.harvest ? String(existing.harvest.weightKg) : "");
  const [moisture, setMoisture] = useState(existing?.harvest ? String(existing.harvest.moisturePercent) : "");
  const [error, setError] = useState("");
  if (!data || !account) return null;
  const readOnly = !can(account.role, "record");
  const linkedBookings = visibleBookings(data, account).filter(
    (item) => item.fieldId === fieldId && item.operationType === operation && item.status !== "cancelled",
  );

  async function save() {
    setError("");
    if (!field) {
      setError("請選擇田區");
      return;
    }
    try {
      await farm.saveRecord({
        id: existing?.id,
        bookingId:
          existing?.bookingId ??
          (booking && booking.fieldId === fieldId && booking.operationType === operation ? booking.id : undefined) ??
          (linkedBookings.length === 1 ? linkedBookings[0].id : undefined),
        clientId: field.clientId,
        fieldId,
        operationType: operation,
        completedAt: taipeiLocalToIso(completedAt),
        operatorName,
        photos,
        note,
        spray: operation === "spray" ? { pesticideName: pesticide, dosage, phiDays: Number(phi) } : undefined,
        harvest: operation === "harvest" ? { weightKg: Number(weight), moisturePercent: Number(moisture) } : undefined,
      });
      farm.notify("已記下完工");
      farm.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "儲存失敗");
    }
  }

  return (
    <div className="grid gap-4">
      <FieldBlock label="田區">
        <SelectInput disabled={readOnly || Boolean(booking)} value={fieldId} onChange={(event) => setFieldId(event.target.value)}>
          {fields.map((item) => (
            <option key={item.id} value={item.id}>
              {clientName(data, item.clientId)}・{fieldLabel(data, item.id)}
            </option>
          ))}
        </SelectInput>
      </FieldBlock>
      <div className="grid grid-cols-2 gap-2">
        {OPERATION_ORDER.map((item) => (
          <button
            key={item}
            type="button"
            disabled={readOnly || Boolean(booking)}
            onClick={() => setOperation(item)}
            className={item === operation ? "h-11 rounded-xl bg-primary text-sm text-primary-foreground" : "h-11 rounded-xl bg-secondary text-sm"}
          >
            {OPERATIONS[item].short}
          </button>
        ))}
      </div>
      <FieldBlock label="完工時間" hint="以台灣時間記入">
        <TextInput disabled={readOnly} type="datetime-local" value={completedAt} onChange={(event) => setCompletedAt(event.target.value)} />
      </FieldBlock>
      <FieldBlock label="操作員">
        <TextInput disabled={readOnly} value={operatorName} onChange={(event) => setOperatorName(event.target.value)} />
      </FieldBlock>
      {operation === "spray" ? (
        <div className="grid gap-3 rounded-2xl bg-[#f8efe8] p-3">
          <p className="text-sm leading-relaxed text-[#7a341f]">藥名、劑量、安全採收期請依標籤與合法用藥規定填寫。本程式只幫你記下，不提供用藥建議。</p>
          <FieldBlock label="藥劑名稱">
            <TextInput disabled={readOnly} value={pesticide} onChange={(event) => setPesticide(event.target.value)} />
          </FieldBlock>
          <FieldBlock label="劑量" hint="例如每公頃 0.5 公升">
            <TextInput disabled={readOnly} value={dosage} onChange={(event) => setDosage(event.target.value)} />
          </FieldBlock>
          <FieldBlock label="安全採收期（天）">
            <TextInput disabled={readOnly} inputMode="numeric" value={phi} onChange={(event) => setPhi(event.target.value)} />
          </FieldBlock>
        </div>
      ) : null}
      {operation === "harvest" ? (
        <div className="grid grid-cols-2 gap-2">
          <FieldBlock label="重量（公斤）">
            <TextInput disabled={readOnly} inputMode="decimal" value={weight} onChange={(event) => setWeight(event.target.value)} />
          </FieldBlock>
          <FieldBlock label="含水率（%）" hint="不換算乾穀">
            <TextInput disabled={readOnly} inputMode="decimal" value={moisture} onChange={(event) => setMoisture(event.target.value)} />
          </FieldBlock>
        </div>
      ) : null}
      <FieldBlock label="備註">
        <AreaInput disabled={readOnly} value={note} onChange={(event) => setNote(event.target.value)} />
      </FieldBlock>
      <div className="grid gap-2">
        <p className="text-sm font-medium">照片</p>
        <PhotoGrid photos={photos} onRemove={readOnly ? undefined : (photoId) => setPhotos((prev) => prev.filter((photo) => photo.id !== photoId))} />
        {!readOnly ? (
          <TextInput
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="h-auto py-2"
            onChange={(event) => {
              void farm.addPhotos(event.target.files).then((refs) => setPhotos((prev) => [...prev, ...refs]));
              event.target.value = "";
            }}
          />
        ) : null}
      </div>
      {booking ? <p className="text-sm text-muted-foreground">這筆會把預約 {booking.plannedDate} 標成已完工。</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {!readOnly ? <PrimaryButton onClick={() => void save()}>儲存完工回報</PrimaryButton> : null}
    </div>
  );
}
