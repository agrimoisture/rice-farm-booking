import { OPERATIONS, STATUS_LABEL } from "./operations";
import type { FarmData } from "./types";

export function bookingsCsv(data: FarmData): string {
  const header = ["日期", "作業", "案主", "地段", "地號", "面積公頃", "開始", "結束", "台數", "狀態", "備註"];
  const lines = data.bookings
    .slice()
    .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate) || a.windowStart.localeCompare(b.windowStart))
    .map((booking) => {
      const client = data.clients.find((item) => item.id === booking.clientId);
      const field = data.fields.find((item) => item.id === booking.fieldId);
      return [
        booking.plannedDate,
        OPERATIONS[booking.operationType].label,
        client?.name ?? "",
        field?.section ?? "",
        field?.lotNumber ?? "",
        String(booking.areaHa),
        booking.windowStart,
        booking.windowEnd,
        String(booking.machineUnits),
        STATUS_LABEL[booking.status],
        booking.note,
      ];
    });
  return `\uFEFF${[header, ...lines].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}
