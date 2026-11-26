"use client";

import { OpBadge, StatusBadge } from "@/components/bits";
import { useFarm } from "@/components/farm-context";
import { formatHa } from "@/lib/area";
import { addDays, formatDate, taipeiToday, weekday } from "@/lib/dates";
import { OPERATION_ORDER, OP_BAR } from "@/lib/operations";
import { dayLoad } from "@/lib/scheduling";
import { clientName, fieldLabel, visibleBookings } from "@/lib/view";
import { cn } from "cn";
import { useState } from "react";

export function ScheduleScreen() {
  const farm = useFarm();
  const [anchor, setAnchor] = useState(taipeiToday());
  if (!farm.data || !farm.account) return null;
  const days = Array.from({ length: 7 }, (_, index) => addDays(anchor, index));
  const visible = new Set(visibleBookings(farm.data, farm.account).map((booking) => booking.id));

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="h-10 rounded-xl bg-secondary px-3 text-sm" onClick={() => setAnchor(addDays(anchor, -7))}>
          上一週
        </button>
        <button type="button" className="h-10 rounded-xl bg-secondary px-3 text-sm" onClick={() => setAnchor(taipeiToday())}>
          本週
        </button>
        <button type="button" className="h-10 rounded-xl bg-secondary px-3 text-sm" onClick={() => setAnchor(addDays(anchor, 7))}>
          下一週
        </button>
      </div>
      {days.map((day) => (
        <section key={day} className="rounded-2xl bg-card p-3 ring-1 ring-foreground/10">
          <h2 className="font-medium">
            {formatDate(day)} 週{weekday(day)}
            {day === taipeiToday() ? "・今天" : ""}
          </h2>
          <div className="mt-3 grid gap-3">
            {OPERATION_ORDER.map((operation) => {
              const load = dayLoad(farm.data!, day, operation);
              const mine = load.items.filter((booking) => visible.has(booking.id));
              if (mine.length === 0 && !load.overArea) return null;
              const ratio = load.cap.dailyHa > 0 ? Math.min(100, (load.areaHa / load.cap.dailyHa) * 100) : mine.length ? 100 : 0;
              return (
                <div key={operation}>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <OpBadge operation={operation} />
                    <span className={cn("text-xs", load.overArea || load.overUnits ? "text-[#7a341f]" : "text-muted-foreground")}>
                      {formatHa(load.areaHa)} / {formatHa(load.cap.dailyHa)}
                      {load.overUnits ? `・同時段超過 ${load.cap.count} 台` : ""}
                    </span>
                  </div>
                  <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full", load.overArea ? "bg-[#a33b24]" : OP_BAR[operation])} style={{ width: `${ratio}%` }} />
                  </div>
                  <ul className="grid gap-1">
                    {mine.map((booking) => (
                      <li key={booking.id}>
                        <button type="button" className="flex w-full items-center justify-between gap-2 text-left text-sm" onClick={() => farm.push({ name: "booking", id: booking.id })}>
                          <span>
                            {booking.windowStart} {clientName(farm.data!, booking.clientId)} {fieldLabel(farm.data!, booking.fieldId)}
                          </span>
                          <StatusBadge status={booking.status} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
