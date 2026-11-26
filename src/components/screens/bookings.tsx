"use client";

import { EmptyState, FieldBlock, NoticeList, OpBadge, PrimaryButton, QuietButton, SelectInput, SequenceStrip, StatusBadge, TextInput } from "@/components/bits";
import { Checkbox } from "@/components/ui/checkbox";
import { useFarm } from "@/components/farm-context";
import { formatHa, round2, toHa } from "@/lib/area";
import { formatDate, taipeiToday } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { OPERATIONS, OPERATION_ORDER } from "@/lib/operations";
import { hasBlockingNotice, noticesForBooking, noticesForRole } from "@/lib/scheduling";
import type { BookingStatus, OperationType } from "@/lib/types";
import { clientName, fieldLabel, visibleBookings, visibleClients, visibleFields } from "@/lib/view";
import { useMemo, useState } from "react";

export function BookingsScreen() {
  const farm = useFarm();
  const [operation, setOperation] = useState<OperationType | "all">("all");
  const [showCancelled, setShowCancelled] = useState(false);
  if (!farm.data || !farm.account) return null;
  const bookings = visibleBookings(farm.data, farm.account)
    .filter((booking) => (operation === "all" ? true : booking.operationType === operation))
    .filter((booking) => (showCancelled ? true : booking.status !== "cancelled"))
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate) || a.windowStart.localeCompare(b.windowStart));

  return (
    <div className="grid gap-3">
      <div className="flex gap-2 overflow-x-auto pb-1">
        <FilterChip active={operation === "all"} onClick={() => setOperation("all")} label="全部" />
        {OPERATION_ORDER.map((item) => (
          <FilterChip key={item} active={operation === item} onClick={() => setOperation(item)} label={OPERATIONS[item].short} />
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <Checkbox checked={showCancelled} onCheckedChange={(checked) => setShowCancelled(Boolean(checked))} />
        顯示已取消
      </label>
      {can(farm.account.role, "editBooking") ? (
        <PrimaryButton onClick={() => farm.push({ name: "booking" })}>新增預約</PrimaryButton>
      ) : null}
      {bookings.length === 0 ? (
        <EmptyState title="這個條件沒有預約" body="換個作業，或新增一筆。取消的預約預設先藏起來。" />
      ) : (
        bookings.map((booking) => (
          <button
            key={booking.id}
            type="button"
            onClick={() => farm.push({ name: "booking", id: booking.id })}
            className="rounded-2xl bg-card p-3 text-left ring-1 ring-foreground/10"
          >
            <div className="flex items-center justify-between gap-2">
              <OpBadge operation={booking.operationType} />
              <StatusBadge status={booking.status} />
            </div>
            <p className="mt-2 font-medium">
              {formatDate(booking.plannedDate)}　{clientName(farm.data!, booking.clientId)}
            </p>
            <p className="text-sm text-muted-foreground">
              {fieldLabel(farm.data!, booking.fieldId)}・{booking.windowStart}–{booking.windowEnd}・{formatHa(booking.areaHa)}
            </p>
          </button>
        ))
      )}
    </div>
  );
}

function FilterChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={active ? "h-9 shrink-0 rounded-full bg-primary px-3 text-sm text-primary-foreground" : "h-9 shrink-0 rounded-full bg-secondary px-3 text-sm"}
    >
      {label}
    </button>
  );
}

export function BookingFormScreen({ id }: { id?: string }) {
  const farm = useFarm();
  const data = farm.data;
  const account = farm.account;
  const existing = data?.bookings.find((booking) => booking.id === id);
  const clients = data && account ? visibleClients(data, account) : [];
  const [clientId, setClientId] = useState(existing?.clientId ?? clients[0]?.id ?? "");
  const fields = data ? visibleFields(data, account).filter((field) => field.clientId === clientId) : [];
  const [fieldId, setFieldId] = useState(existing?.fieldId ?? fields[0]?.id ?? "");
  const [operation, setOperation] = useState<OperationType>(existing?.operationType ?? "transplant");
  const [date, setDate] = useState(existing?.plannedDate ?? taipeiToday());
  const [area, setArea] = useState(existing ? String(existing.areaHa) : "");
  const [units, setUnits] = useState(existing ? String(existing.machineUnits) : "1");
  const [start, setStart] = useState(existing?.windowStart ?? OPERATIONS.transplant.defaultWindow.start);
  const [end, setEnd] = useState(existing?.windowEnd ?? OPERATIONS.transplant.defaultWindow.end);
  const [note, setNote] = useState(existing?.note ?? "");
  const [ack, setAck] = useState(false);
  const [error, setError] = useState("");

  const notices = useMemo(() => {
    if (!data || !fieldId || !(Number(area) > 0)) return [];
    return noticesForRole(
      noticesForBooking(data, {
        id: existing?.id ?? "new",
        fieldId,
        operationType: operation,
        plannedDate: date,
        areaHa: Number(area),
        machineUnits: Number(units) || 0,
        windowStart: start,
        windowEnd: end,
      }),
      farm.account?.role ?? "owner",
    );
  }, [area, data, date, end, existing?.id, farm.account?.role, fieldId, operation, start, units]);

  if (!data || !account) return null;
  const locked = existing?.status === "locked" || existing?.status === "done" || existing?.status === "cancelled";
  const readOnly = account.role === "client" || locked;
  const meta = OPERATIONS[operation];

  function chooseClient(next: string) {
    setClientId(next);
    const first = data!.fields.find((field) => field.clientId === next);
    if (first) chooseField(first.id);
  }

  function chooseField(next: string) {
    setFieldId(next);
    const field = data!.fields.find((item) => item.id === next);
    if (field && !existing) setArea(String(round2(toHa(field.workArea, field.workUnit))));
  }

  async function save(status: BookingStatus) {
    setError("");
    if (hasBlockingNotice(notices) && !ack) {
      setError("有產能、搶機、順序或安全採收期提醒。請調整，或勾選已知悉仍要儲存。");
      return;
    }
    try {
      await farm.saveBooking({
        id: existing?.id,
        clientId,
        fieldId,
        operationType: operation,
        plannedDate: date,
        areaHa: Number(area),
        machineUnits: Number(units),
        windowStart: start,
        windowEnd: end,
        note,
        status,
      });
      farm.notify(status === "locked" ? "已確認並鎖定" : status === "confirmed" ? "已確認預約" : "已存成草稿");
      farm.back();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "儲存失敗");
    }
  }

  return (
    <div className="grid gap-4">
      <SequenceStrip current={operation} />
      <p className="text-sm leading-relaxed text-muted-foreground">{meta.sequenceHint}</p>
      {existing ? (
        <div className="flex items-center gap-2">
          <StatusBadge status={existing.status} />
          {existing.status === "locked" ? <span className="text-xs text-muted-foreground">鎖定後不能改日期、面積、時段與台數。</span> : null}
        </div>
      ) : null}
      <FieldBlock label="案主">
        <SelectInput value={clientId} disabled={readOnly} onChange={(event) => chooseClient(event.target.value)}>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </SelectInput>
      </FieldBlock>
      <FieldBlock label="田區">
        <SelectInput value={fieldId} disabled={readOnly} onChange={(event) => chooseField(event.target.value)}>
          {fields.map((field) => (
            <option key={field.id} value={field.id}>
              {fieldLabel(data, field.id)}・{formatHa(toHa(field.workArea, field.workUnit))}
            </option>
          ))}
        </SelectInput>
      </FieldBlock>
      <div className="grid grid-cols-2 gap-2">
        {OPERATION_ORDER.map((item) => (
          <button
            key={item}
            type="button"
            disabled={readOnly}
            onClick={() => {
              setOperation(item);
              if (!existing) {
                setStart(OPERATIONS[item].defaultWindow.start);
                setEnd(OPERATIONS[item].defaultWindow.end);
              }
            }}
            className={item === operation ? "h-11 rounded-xl bg-primary text-sm text-primary-foreground" : "h-11 rounded-xl bg-secondary text-sm"}
          >
            {OPERATIONS[item].label}
          </button>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{meta.timeHint}</p>
      <FieldBlock label="日期">
        <TextInput type="date" value={date} disabled={readOnly} onChange={(event) => setDate(event.target.value)} />
      </FieldBlock>
      <div className="grid grid-cols-2 gap-2">
        <FieldBlock label="公頃" hint={Number(area) > 0 ? `約 ${round2(Number(area) * 10)} 分` : "1 公頃 = 10 分"}>
          <TextInput inputMode="decimal" disabled={readOnly} value={area} onChange={(event) => setArea(event.target.value)} />
        </FieldBlock>
        <FieldBlock label="使用台數">
          <TextInput inputMode="numeric" disabled={readOnly} value={units} onChange={(event) => setUnits(event.target.value)} />
        </FieldBlock>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <FieldBlock label="開始">
          <TextInput type="time" disabled={readOnly} value={start} onChange={(event) => setStart(event.target.value)} />
        </FieldBlock>
        <FieldBlock label="結束">
          <TextInput type="time" disabled={readOnly} value={end} onChange={(event) => setEnd(event.target.value)} />
        </FieldBlock>
      </div>
      <FieldBlock label="備註">
        <TextInput disabled={readOnly} value={note} onChange={(event) => setNote(event.target.value)} />
      </FieldBlock>
      <NoticeList notices={notices} />
      {hasBlockingNotice(notices) && !readOnly ? (
        <label className="flex items-start gap-3 rounded-xl bg-[#f8efe8] p-3 text-sm leading-relaxed text-[#7a341f]">
          <Checkbox className="mt-0.5" checked={ack} onCheckedChange={(checked) => setAck(Boolean(checked))} />
          我已看到提醒，仍要儲存這筆預約。
        </label>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {account.role !== "client" && !locked ? (
        <div className="grid gap-2">
          <QuietButton onClick={() => void save(existing?.status === "confirmed" ? "confirmed" : "draft")}>
            {existing?.status === "confirmed" ? "儲存修改" : "存成草稿"}
          </QuietButton>
          {existing?.status !== "confirmed" ? <PrimaryButton onClick={() => void save("confirmed")}>確認預約</PrimaryButton> : null}
          {can(account.role, "lockBooking") ? <PrimaryButton onClick={() => void save("locked")}>確認並鎖定</PrimaryButton> : null}
        </div>
      ) : null}
      {existing && existing.status !== "cancelled" && existing.status !== "done" && can(account.role, "editBooking") ? (
        <div className="grid gap-2">
          {existing.status === "locked" && can(account.role, "lockBooking") ? (
            <PrimaryButton
              onClick={() => {
                void farm.setBookingStatus(existing.id, "confirmed").then(() => farm.notify("已解除鎖定")).catch((caught: unknown) => {
                  setError(caught instanceof Error ? caught.message : "無法解除鎖定");
                });
              }}
            >
              解除鎖定
            </PrimaryButton>
          ) : null}
          {existing.status !== "locked" ? (
            <QuietButton
              className="text-destructive"
              onClick={() => {
                void farm.setBookingStatus(existing.id, "cancelled").then(() => {
                  farm.notify("已取消預約");
                  farm.back();
                });
              }}
            >
              取消預約
            </QuietButton>
          ) : null}
        </div>
      ) : null}
      {can(account.role, "record") && existing && existing.status !== "cancelled" ? (
        <QuietButton onClick={() => farm.push({ name: "record", bookingId: existing.id })}>回報這筆完工</QuietButton>
      ) : null}
    </div>
  );
}
