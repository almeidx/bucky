import type { TabId } from "../../shared/types.js";

export function normalizeOptionalTabId(value: unknown): TabId | undefined {
  return typeof value === "string" && value.trim() ? (value.trim() as TabId) : undefined;
}

export function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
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
