import { STATE_SCHEMA_VERSION } from "../../shared/constants.js";
import { defaultState } from "../../shared/model.js";
import type { AppState } from "../../shared/types.js";
import { mergeRecentReports } from "../reports/reportPersistence.js";
import { normalizeLayout } from "./stateStoreLayoutNormalization.js";
import { normalizeOptionalTabId, normalizeRestoredTabs } from "./stateStoreTabNormalization.js";

export { normalizeLayout } from "./stateStoreLayoutNormalization.js";
export { normalizeOptionalTabId, normalizeRuntimeTab } from "./stateStoreTabNormalization.js";

export function normalizeState(input: Partial<AppState>): AppState {
  const base = defaultState();
  if (!isSupportedSchemaVersion(input.schemaVersion)) {
    return base;
  }
  const restoredTabs = Array.isArray(input.tabs) ? normalizeRestoredTabs(input.tabs) : [];
  const tabs = restoredTabs.length > 0 ? restoredTabs : base.tabs;
  const restoredActiveTabId = normalizeOptionalTabId(input.activeTabId);
  const activeTabId =
    restoredActiveTabId && tabs.some((tab) => tab.id === restoredActiveTabId)
      ? restoredActiveTabId
      : tabs[0]!.id;
  return {
    schemaVersion: STATE_SCHEMA_VERSION,
    tabs,
    activeTabId,
    layout: normalizeLayout(input.layout, base.layout),
    recentReports: Array.isArray(input.recentReports)
      ? mergeRecentReports(input.recentReports, [])
      : [],
  };
}

function isSupportedSchemaVersion(value: unknown): boolean {
  return value === undefined || value === 0 || value === STATE_SCHEMA_VERSION;
}
