import type { TabId } from "../../shared/types.js";
import { isRecord } from "../../shared/guards.js";
import { normalizeRequiredId, normalizeRequiredString } from "./ipcInputPrimitives.js";

const INVALID_TAB_ID_ERROR = "Tab id must be a non-empty string.";

export function normalizeRequiredTabId(value: unknown): TabId {
  return normalizeRequiredId(value, INVALID_TAB_ID_ERROR) as TabId;
}

export function normalizeRequiredStateString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  return value;
}

export function normalizeOptionalStateId(value: unknown, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return normalizeRequiredString(value, label);
}

export function normalizeRequiredBoolean(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean.`);
  }
  return value;
}

export { isRecord };
