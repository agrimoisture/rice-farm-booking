import type { Role } from "./types";

export type Permission =
  | "manageFarm"
  | "manageAccounts"
  | "manageMachines"
  | "editBooking"
  | "lockBooking"
  | "editField"
  | "record"
  | "exportData";

const OPERATOR: Permission[] = ["editBooking", "editField", "record", "exportData"];

export function can(role: Role, permission: Permission): boolean {
  if (role === "owner") return true;
  if (role === "operator") return OPERATOR.includes(permission);
  return false;
}

export class FarmError extends Error {}

export function assertCan(role: Role, permission: Permission): void {
  if (!can(role, permission)) throw new FarmError("沒有權限做這件事");
}
