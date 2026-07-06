import type {
  AppState,
  BrowseTabState,
  ListPrefixResult,
  ObjectRow,
  RendererSnapshot,
} from "../../../../shared/types.js";

export function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "logs/",
    rows: [row("logs/report.txt")],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
    ...overrides,
  };
}

export function row(key: string): ObjectRow {
  return {
    displayName: key.split("/").at(-1) ?? key,
    id: `object:${key}`,
    key,
    size: 12,
    type: "object",
  };
}

export function stateWithTab(next: RendererSnapshot, active: BrowseTabState): AppState {
  return {
    ...next.state,
    activeTabId: active.id,
    tabs: [active],
  };
}
