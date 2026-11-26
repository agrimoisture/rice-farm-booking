import { formatHa } from "./area";
import { addDays, diffDays } from "./dates";
import { OPERATIONS } from "./operations";
import type { Booking, BookingStatus, FarmData, FieldRecord, MachinePool, OperationType, Role } from "./types";

export const COUNTED_STATUSES: BookingStatus[] = ["draft", "confirmed", "locked", "done"];

export interface Notice {
  kind: "over-capacity" | "machine-conflict" | "sequence" | "phi" | "weather";
  level: "warn" | "info";
  message: string;
}

export interface Capacity {
  count: number;
  dailyHa: number;
}

export interface PhiGate {
  earliest: string;
  pesticide: string;
  phiDays: number;
  sprayedOn: string;
}

export interface Suggestion {
  fieldId: string;
  operation: OperationType;
  tone: "ready" | "wait" | "booked";
  title: string;
  detail: string;
}

export interface DayLoad {
  items: Booking[];
  areaHa: number;
  units: number;
  cap: Capacity;
  overArea: boolean;
  overUnits: boolean;
}

type FarmSlice = Pick<FarmData, "bookings" | "machines" | "records">;

export function poolCapacity(machines: MachinePool[], operation: OperationType): Capacity {
  const pools = machines.filter((machine) => machine.operationType === operation);
  return {
    count: pools.reduce((sum, machine) => sum + machine.count, 0),
    dailyHa: pools.reduce((sum, machine) => sum + machine.count * machine.dailyCapacityHaEach, 0),
  };
}

export function timeToMinutes(value: string): number {
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return 0;
  return hour * 60 + minute;
}

export function windowsOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return timeToMinutes(aStart) < timeToMinutes(bEnd) && timeToMinutes(bStart) < timeToMinutes(aEnd);
}

export function countedBookings(bookings: Booking[], ignoreId?: string): Booking[] {
  return bookings.filter((booking) => booking.id !== ignoreId && COUNTED_STATUSES.includes(booking.status));
}

function datesFor(
  data: Pick<FarmData, "records" | "bookings">,
  fieldId: string,
  operation: OperationType,
  accept: (day: string) => boolean,
): string[] {
  const dates: string[] = [];
  for (const record of data.records) {
    if (record.fieldId !== fieldId || record.operationType !== operation) continue;
    const day = record.completedAt.slice(0, 10);
    if (accept(day)) dates.push(day);
  }
  for (const booking of data.bookings) {
    if (booking.fieldId !== fieldId || booking.operationType !== operation || booking.status !== "done") continue;
    if (accept(booking.plannedDate)) dates.push(booking.plannedDate);
  }
  dates.sort();
  return dates;
}

export function completedOn(
  data: Pick<FarmData, "records" | "bookings">,
  fieldId: string,
  operation: OperationType,
): string | null {
  return datesFor(data, fieldId, operation, () => true).at(-1) ?? null;
}

export function phiGate(records: FieldRecord[], fieldId: string, after?: string | null): PhiGate | null {
  const sprays = records
    .filter((record) => {
      if (record.fieldId !== fieldId || record.operationType !== "spray" || !record.spray) return false;
      if (record.spray.phiDays <= 0) return false;
      const day = record.completedAt.slice(0, 10);
      return !after || day > after;
    })
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const last = sprays[0];
  if (!last?.spray) return null;
  const sprayedOn = last.completedAt.slice(0, 10);
  return {
    sprayedOn,
    pesticide: last.spray.pesticideName,
    phiDays: last.spray.phiDays,
    earliest: addDays(sprayedOn, last.spray.phiDays),
  };
}

function weederTiming(days: number, fromLabel: string): Notice | null {
  if (days < 0) {
    return { kind: "sequence", level: "warn", message: `水鴨日期比${fromLabel}還早。` };
  }
  if (days < 7) {
    return {
      kind: "sequence",
      level: "warn",
      message: `距${fromLabel}只有 ${days} 天。機器水鴨建議插秧後約 10–20 天、秧苗立穩再下田。`,
    };
  }
  if (days > 25) {
    return {
      kind: "sequence",
      level: "info",
      message: `距${fromLabel}已 ${days} 天，雜草可能偏大，下田前先看草勢。`,
    };
  }
  return null;
}

export function noticesForBooking(
  data: FarmSlice,
  booking: Pick<
    Booking,
    "id" | "fieldId" | "operationType" | "plannedDate" | "areaHa" | "machineUnits" | "windowStart" | "windowEnd"
  >,
): Notice[] {
  const notices: Notice[] = [];
  const operation = booking.operationType;
  const label = OPERATIONS[operation].short;
  const cap = poolCapacity(data.machines, operation);
  const sameDay = countedBookings(data.bookings, booking.id).filter(
    (item) => item.plannedDate === booking.plannedDate && item.operationType === operation,
  );
  const area = sameDay.reduce((sum, item) => sum + item.areaHa, 0) + booking.areaHa;
  if (cap.dailyHa <= 0) {
    notices.push({
      kind: "over-capacity",
      level: "warn",
      message: `還沒有設定${label}機具，無法判斷這天做不做得完。`,
    });
  } else if (area > cap.dailyHa + 1e-9) {
    notices.push({
      kind: "over-capacity",
      level: "warn",
      message: `這天${label}合計 ${formatHa(area)}，超過日產能 ${formatHa(cap.dailyHa)}。`,
    });
  }

  const overlapping = sameDay.filter((item) =>
    windowsOverlap(item.windowStart, item.windowEnd, booking.windowStart, booking.windowEnd),
  );
  const units = overlapping.reduce((sum, item) => sum + item.machineUnits, 0) + booking.machineUnits;
  if (cap.count > 0 && units > cap.count) {
    notices.push({
      kind: "machine-conflict",
      level: "warn",
      message: `同時段要 ${units} 台${label}機，目前只有 ${cap.count} 台。`,
    });
  }

  if (operation === "weeder") {
    const transplanted = completedOn(data, booking.fieldId, "transplant");
    if (!transplanted) {
      const planned = countedBookings(data.bookings, booking.id).find(
        (item) =>
          item.fieldId === booking.fieldId &&
          item.operationType === "transplant" &&
          item.plannedDate <= booking.plannedDate,
      );
      if (!planned) {
        notices.push({
          kind: "sequence",
          level: "warn",
          message: "這塊田還沒有插秧紀錄。機器水鴨要排在插秧之後。",
        });
      } else {
        const timing = weederTiming(diffDays(planned.plannedDate, booking.plannedDate), "預約插秧日");
        if (timing) notices.push(timing);
      }
    } else {
      const timing = weederTiming(diffDays(transplanted, booking.plannedDate), "插秧完成日");
      if (timing) notices.push(timing);
    }
  }

  if ((operation === "spray" || operation === "harvest") && !completedOn(data, booking.fieldId, "transplant")) {
    notices.push({
      kind: "sequence",
      level: "info",
      message: "這塊田還沒有插秧紀錄。請再確認是不是選錯田。",
    });
  }

  if (operation === "harvest") {
    const gate = phiGate(data.records, booking.fieldId);
    if (gate && booking.plannedDate < gate.earliest) {
      notices.push({
        kind: "phi",
        level: "warn",
        message: `尚未過安全採收期。${gate.pesticide}於 ${gate.sprayedOn} 施用，安全採收期 ${gate.phiDays} 天，最早 ${gate.earliest}。`,
      });
    }
  }

  const weather = OPERATIONS[operation].weatherNote;
  if (weather) notices.push({ kind: "weather", level: "info", message: weather });
  return notices;
}

export function dayLoad(data: FarmSlice, day: string, operation: OperationType): DayLoad {
  const items = countedBookings(data.bookings).filter(
    (booking) => booking.plannedDate === day && booking.operationType === operation,
  );
  const cap = poolCapacity(data.machines, operation);
  const areaHa = items.reduce((sum, booking) => sum + booking.areaHa, 0);
  const units = items.reduce((sum, booking) => sum + booking.machineUnits, 0);
  return {
    items,
    areaHa,
    units,
    cap,
    overArea: cap.dailyHa > 0 ? areaHa > cap.dailyHa + 1e-9 : items.length > 0,
    overUnits: cap.count > 0 && units > cap.count,
  };
}

function plannedBooking(
  data: FarmData,
  fieldId: string,
  operation: OperationType,
  inCycle: (day: string) => boolean,
): Booking | undefined {
  return countedBookings(data.bookings)
    .filter(
      (booking) =>
        booking.fieldId === fieldId &&
        booking.operationType === operation &&
        booking.status !== "done" &&
        inCycle(booking.plannedDate),
    )
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))[0];
}

export function suggestForField(data: FarmData, fieldId: string, today: string): Suggestion {
  const cycleStart = completedOn(data, fieldId, "harvest");
  const inCycle = (day: string) => !cycleStart || day > cycleStart;
  const order: OperationType[] = ["transplant", "weeder", "spray", "harvest"];

  for (const operation of order) {
    const done = datesFor(data, fieldId, operation, inCycle).at(-1);
    if (done) continue;
    const label = OPERATIONS[operation].label;
    const planned = plannedBooking(data, fieldId, operation, inCycle);
    if (planned) {
      const warnings = noticesForBooking(data, planned).filter((notice) => notice.level === "warn");
      if (warnings.length > 0) {
        return {
          fieldId,
          operation,
          tone: "wait",
          title: `${label}已排，但先看提醒`,
          detail: `${planned.plannedDate}　${warnings[0].message}`,
        };
      }
      return {
        fieldId,
        operation,
        tone: "booked",
        title: `已排${label}`,
        detail: `${planned.plannedDate}　${planned.windowStart}–${planned.windowEnd}`,
      };
    }

    if (operation === "weeder") {
      const transplanted = datesFor(data, fieldId, "transplant", inCycle).at(-1);
      if (!transplanted) {
        return { fieldId, operation, tone: "wait", title: "下一步：機器水鴨", detail: "先有插秧，才能排水鴨。" };
      }
      const days = diffDays(transplanted, today);
      if (days < 7) {
        return {
          fieldId,
          operation,
          tone: "wait",
          title: "水鴨再等幾天",
          detail: `距插秧 ${days} 天。建議約 10–20 天、秧苗立穩再下田。`,
        };
      }
      return {
        fieldId,
        operation,
        tone: "ready",
        title: "建議下一步：機器水鴨",
        detail: `距插秧 ${days} 天，可以排進行程。`,
      };
    }

    if (operation === "harvest") {
      const gate = phiGate(data.records, fieldId, cycleStart);
      if (gate && today < gate.earliest) {
        return {
          fieldId,
          operation,
          tone: "wait",
          title: "收割先等安全採收期",
          detail: `${gate.pesticide}要到 ${gate.earliest} 才滿 ${gate.phiDays} 天。`,
        };
      }
      return {
        fieldId,
        operation,
        tone: "ready",
        title: "建議下一步：收割",
        detail: "安全採收期已過或尚未有用藥紀錄。下田前仍請自己看天氣。",
      };
    }

    if (operation === "spray") {
      return {
        fieldId,
        operation,
        tone: "ready",
        title: "建議下一步：灑藥",
        detail: "請依田間狀況決定，並挑無風無雨的時段。本程式不提供用藥建議。",
      };
    }

    return {
      fieldId,
      operation: "transplant",
      tone: "ready",
      title: cycleStart ? "下一輪從插秧開始" : "建議下一步：插秧",
      detail: cycleStart ? `上一輪收割在 ${cycleStart}。` : "這塊田這一輪還沒有作業紀錄。",
    };
  }

  return {
    fieldId,
    operation: "transplant",
    tone: "ready",
    title: "這一輪都記完了",
    detail: "若要進下一輪，直接新增插秧預約。",
  };
}

export function hasBlockingNotice(notices: Notice[]): boolean {
  return notices.some((notice) => notice.level === "warn");
}

export function noticesForRole(notices: Notice[], role: Role): Notice[] {
  if (role !== "client") return notices;
  return notices.filter((notice) => notice.kind !== "over-capacity" && notice.kind !== "machine-conflict");
}
