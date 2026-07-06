import type { ConnectionId, TabId } from "../../shared/types.js";

export function normalizeTabId(value: unknown): TabId {
  return (typeof value === "string" && value.trim() ? value.trim() : crypto.randomUUID()) as TabId;
}

export function normalizeConnectionId(value: unknown): ConnectionId | undefined {
  return typeof value === "string" && value.trim() ? (value.trim() as ConnectionId) : undefined;
}
