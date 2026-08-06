import {
  CONFIG_SCHEMA_VERSION,
  DEFAULT_CONNECTION_CONCURRENCY,
  DEFAULT_ROW_SOFT_CEILING,
} from "./constants.js";
import type { AppConfig, AppState, BrowseTabState } from "./types.js";

export function nowIso(): string {
  return new Date().toISOString();
}

export function createId<T extends string>(prefix: string): string & { readonly __brand: T } {
  const crypto = globalThis.crypto;
  const id =
    typeof crypto?.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${id}` as string & { readonly __brand: T };
}

export function defaultConfig(): AppConfig {
  return {
    schemaVersion: CONFIG_SCHEMA_VERSION,
    rowSoftCeiling: DEFAULT_ROW_SOFT_CEILING,
    alwaysAskDownloadDirectory: false,
    verboseLogging: false,
    connections: [],
  };
}

export function defaultState(): AppState {
  const tab = createDefaultTab();
  return {
    schemaVersion: 1,
    activeTabId: tab.id,
    tabs: [tab],
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

export function createDefaultTab(): BrowseTabState {
  return {
    id: createId<"TabId">("tab"),
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

export function connectionConcurrency(): number {
  return DEFAULT_CONNECTION_CONCURRENCY;
}
