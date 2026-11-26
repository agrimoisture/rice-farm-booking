"use client";

import { EmptyState, NoticeList, OpBadge, PrimaryButton, SequenceStrip, StatusBadge } from "@/components/bits";
import { useFarm } from "@/components/farm-context";
import { formatHa } from "@/lib/area";
import { formatDateLong, taipeiToday } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { OPERATIONS, OPERATION_ORDER, OP_BAR } from "@/lib/operations";
import { dayLoad, noticesForBooking, noticesForRole, suggestForField } from "@/lib/scheduling";
import { clientName, fieldLabel, visibleBookings, visibleFields } from "@/lib/view";
import { cn } from "cn";

export function TodayScreen() {
  const farm = useFarm();
  const account = farm.account;
  const data = farm.data;
  if (!data || !account) return null;
  const today = taipeiToday();
  const bookings = visibleBookings(data, account).filter(
    (booking) => booking.plannedDate === today && booking.status !== "cancelled",
  );
  const fields = visibleFields(data, account);
  const suggestions = fields
    .map((field) => suggestForField(data, field.id, today))
    .sort((a, b) => ({ wait: 0, ready: 1, booked: 2 })[a.tone] - ({ wait: 0, ready: 1, booked: 2 })[b.tone]);
  const loads = OPERATION_ORDER.map((operation) => ({ operation, load: dayLoad(data, today, operation) })).filter(
    (item) => item.load.items.length > 0,
  );
  const warnings = bookings.flatMap((booking) =>
    noticesForBooking(data, booking)
      .filter((notice) => notice.level === "warn")
      .map((notice) => ({ ...notice, message: `${fieldLabel(data, booking.fieldId)}：${notice.message}` })),
  );
  const shownWarnings = noticesForRole(warnings, account.role);

  return (
    <div className="grid gap-5">
      <section>
        <p className="text-sm text-muted-foreground">{formatDateLong(today)}</p>
        <h2 className="mt-1 text-2xl font-medium">
          {account.name}，今天 {bookings.length} 筆作業
        </h2>
        {account.role === "client" ? <p className="mt-1 text-sm text-muted-foreground">只顯示你的田和預約。</p> : null}
      </section>

      {account.role !== "client" && loads.length > 0 ? (
        <section className="grid gap-3">
          {loads.map(({ operation, load }) => (
            <article key={operation} className="rounded-2xl bg-card p-3 ring-1 ring-foreground/10">
              <div className="mb-2 flex items-center justify-between">
                <OpBadge operation={operation} />
                <span className="text-xs text-muted-foreground">
                  {load.units} / {load.cap.count} 台
                </span>
              </div>
              <div className="mb-1 flex justify-between text-xs">
                <span>{formatHa(load.areaHa)}</span>
                <span className={load.overArea || load.overUnits ? "text-[#7a341f]" : "text-muted-foreground"}>
                  日產能 {formatHa(load.cap.dailyHa)}
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full", load.overArea ? "bg-[#a33b24]" : OP_BAR[operation])}
                  style={{ width: `${Math.min(100, load.cap.dailyHa > 0 ? (load.areaHa / load.cap.dailyHa) * 100 : 100)}%` }}
                />
              </div>
            </article>
          ))}
        </section>
      ) : null}

      {shownWarnings.length > 0 ? (
        <section className="grid gap-2">
          <h3 className="font-medium">今天要先看的提醒</h3>
          <NoticeList notices={shownWarnings} />
        </section>
      ) : null}

      <section className="grid gap-2">
        <div className="flex items-center justify-between">
          <h3 className="font-medium">今日行程</h3>
          {can(account.role, "editBooking") ? (
            <PrimaryButton className="h-9" onClick={() => farm.push({ name: "booking" })}>
              新增預約
            </PrimaryButton>
          ) : null}
        </div>
        {bookings.length === 0 ? (
          <EmptyState title="今天沒有排工" body="可以從建議下一步排進預約，或先看明天以後的行程。" />
        ) : (
          bookings
            .slice()
            .sort((a, b) => a.windowStart.localeCompare(b.windowStart))
            .map((booking) => (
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
                  {clientName(data, booking.clientId)}・{fieldLabel(data, booking.fieldId)}
                </p>
                <p className="text-sm text-muted-foreground">
                  {booking.windowStart}–{booking.windowEnd}・{formatHa(booking.areaHa)}・{booking.machineUnits} 台
                </p>
              </button>
            ))
        )}
      </section>

      <section className="grid gap-2">
        <h3 className="font-medium">每塊田的下一步</h3>
        <SequenceStrip />
        <p className="text-xs leading-relaxed text-muted-foreground">順序是插秧 → 水鴨 → 灑藥 → 收割。這是提醒，不是用藥或栽培建議。</p>
        {suggestions.map((suggestion) => (
          <article key={suggestion.fieldId} className="rounded-2xl bg-card p-3 ring-1 ring-foreground/10">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium">{fieldLabel(data, suggestion.fieldId)}</p>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-xs",
                  suggestion.tone === "wait"
                    ? "bg-[#f8efe8] text-[#7a341f]"
                    : suggestion.tone === "booked"
                      ? "bg-secondary"
                      : "bg-emerald-100 text-emerald-950",
                )}
              >
                {suggestion.tone === "wait" ? "先等" : suggestion.tone === "booked" ? "已排" : "可排"}
              </span>
            </div>
            <p className="mt-1 text-sm">{suggestion.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{suggestion.detail}</p>
            <p className="mt-1 text-xs text-muted-foreground">{clientName(data, data.fields.find((field) => field.id === suggestion.fieldId)?.clientId ?? "")}</p>
            {can(account.role, "editBooking") && suggestion.tone !== "booked" ? (
              <button
                type="button"
                className="mt-2 text-sm font-medium text-primary"
                onClick={() => farm.push({ name: "booking" })}
              >
                排{OPERATIONS[suggestion.operation].short}
              </button>
            ) : null}
          </article>
        ))}
      </section>
    </div>
  );
}
