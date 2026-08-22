import type { TabId } from "../../shared/types.js";
import { isRecord } from "../../shared/guards.js";
import { normalizeRequiredString } from "../normalization.js";
import { normalizeRequiredId } from "./ipcInputPrimitives.js";

const INVALID_TAB_ID_ERROR = "Tab id must be a non-empty string.";

export function normalizeRequiredTabId(value: unknown): TabId {
  return normalizeRequiredId(value, INVALID_TAB_ID_ERROR) as TabId;
}

export function normalizeOptionalStateId(value: unknown, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  return normalizeRequiredString(value, label);
}

export { isRecord };
