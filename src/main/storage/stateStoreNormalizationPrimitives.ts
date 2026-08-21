import type { TabId } from "../../shared/types.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";

export function normalizeOptionalTabId(value: unknown): TabId | undefined {
  return normalizeOptionalTrimmedString(value) as TabId | undefined;
}

export function normalizeString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

export function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return [
    ...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0)),
  ];
}
