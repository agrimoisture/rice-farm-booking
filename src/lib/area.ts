import type { AreaUnit } from "./types";

export const FEN_PER_HA = 10;

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return round2(value).toString();
}

export function toHa(value: number, unit: AreaUnit): number {
  if (!Number.isFinite(value)) return 0;
  return unit === "ha" ? value : value / FEN_PER_HA;
}

export function fromHa(ha: number, unit: AreaUnit): number {
  if (!Number.isFinite(ha)) return 0;
  return unit === "ha" ? ha : ha * FEN_PER_HA;
}

export function formatHa(ha: number): string {
  return `${formatNumber(ha)} 公頃（${formatNumber(ha * FEN_PER_HA)} 分）`;
}

export function formatArea(value: number, unit: AreaUnit): string {
  return formatHa(toHa(value, unit));
}
