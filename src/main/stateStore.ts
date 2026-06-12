import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { STATE_SCHEMA_VERSION } from "../shared/constants.js";
import { createDefaultTab, defaultState } from "../shared/model.js";
import type {
  AppState,
  BrowseLocation,
  BrowseTabState,
  ConnectionId,
  OperationReport,
  SortColumn,
  SortDirection,
  TabId,
} from "../shared/types.js";
import type { AppPaths } from "./paths.js";
import { mergeRecentReports, operationReportsEqual } from "./reportPersistence.js";

export class StateStore {
  private state: AppState = defaultState();

  constructor(private readonly paths: AppPaths) {}

  get snapshot(): AppState {
    return structuredClone(this.state);
  }

  async load(): Promise<AppState> {
    try {
      const raw = await readFile(this.paths.stateFile, "utf8");
      this.state = normalizeState(JSON.parse(raw) as Partial<AppState>);
      await repairFileMode(this.paths.stateFile);
    } catch {
      this.state = defaultState();
      await this.save();
    }
    return this.snapshot;
  }

  async save(): Promise<void> {
    const tmp = `${this.paths.stateFile}.tmp`;
    await writeFile(tmp, JSON.stringify(this.state, null, 2), { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.stateFile);
  }

  async updateTab(tab: BrowseTabState): Promise<AppState> {
    const next = normalizeTab(tab, { restoreShell: false });
    const index = this.state.tabs.findIndex((candidate) => candidate.id === next.id);
    if (index === -1) {
      this.state.tabs.push(next);
    } else {
      this.state.tabs[index] = next;
    }
    this.state.activeTabId = next.id;
    await this.save();
    return this.snapshot;
  }

  async closeTab(tabId: TabId): Promise<AppState> {
    const normalizedTabId = normalizeOptionalTabId(tabId);
    if (!normalizedTabId) {
      return this.snapshot;
    }
    if (!this.state.tabs.some((tab) => tab.id === normalizedTabId)) {
      return this.snapshot;
    }
    this.state.tabs = this.state.tabs.filter((tab) => tab.id !== normalizedTabId);
    if (this.state.tabs.length === 0) {
      this.state.tabs = [createDefaultTab()];
    }
    if (this.state.activeTabId === normalizedTabId) {
      this.state.activeTabId = this.state.tabs[0]!.id;
    }
    await this.save();
    return this.snapshot;
  }

  async setLayout(layout: AppState["layout"]): Promise<AppState> {
    this.state.layout = normalizeLayout(layout, this.state.layout);
    await this.save();
    return this.snapshot;
  }

  async setRecentReports(reports: OperationReport[]): Promise<AppState> {
    const next = mergeRecentReports(reports, []);
    if (!operationReportsEqual(this.state.recentReports, next)) {
      this.state.recentReports = next;
      await this.save();
    }
    return this.snapshot;
  }
}

async function repairFileMode(path: string): Promise<void> {
  try {
    await chmod(path, 0o600);
  } catch {
    return undefined;
  }
}

function normalizeState(input: Partial<AppState>): AppState {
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

function normalizeRestoredTabs(input: unknown[]): BrowseTabState[] {
  const seen = new Set<string>();
  return input
    .filter(
      (tab): tab is Partial<BrowseTabState> =>
        Boolean(tab) && typeof tab === "object" && !Array.isArray(tab),
    )
    .map((tab) => {
      const normalized = normalizeTab(tab, { restoreShell: true });
      if (!seen.has(normalized.id)) {
        seen.add(normalized.id);
        return normalized;
      }
      let id = normalizeTabId(undefined);
      while (seen.has(id)) {
        id = normalizeTabId(undefined);
      }
      seen.add(id);
      return { ...normalized, id };
    });
}

function normalizeTab(
  input: Partial<BrowseTabState>,
  options: { restoreShell: boolean },
): BrowseTabState {
  return {
    id: normalizeTabId(input.id),
    connectionId: normalizeConnectionId(input.connectionId),
    bucket: normalizeOptionalString(input.bucket),
    prefix: normalizeString(input.prefix, ""),
    filterText: normalizeString(input.filterText, ""),
    sort: normalizeSort(input.sort),
    selectedKeys: normalizeStringList(input.selectedKeys),
    selectedRowIds: normalizeStringList(input.selectedRowIds),
    loaded: options.restoreShell ? false : normalizeBoolean(input.loaded, false),
    historyBack: normalizeHistory(input.historyBack),
    historyForward: normalizeHistory(input.historyForward),
  };
}

function normalizeLayout(input: unknown, fallback: AppState["layout"]): AppState["layout"] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return fallback;
  }
  const layout = input as Partial<AppState["layout"]>;
  return {
    inspectorOpen: normalizeBoolean(layout.inspectorOpen, fallback.inspectorOpen),
    transferDrawerOpen: normalizeBoolean(layout.transferDrawerOpen, fallback.transferDrawerOpen),
    diagnosticsOpen: normalizeBoolean(layout.diagnosticsOpen, fallback.diagnosticsOpen),
  };
}

function normalizeSort(input: unknown): BrowseTabState["sort"] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  const sort = input as Partial<NonNullable<BrowseTabState["sort"]>>;
  if (!isSortColumn(sort.column) || !isSortDirection(sort.direction)) {
    return undefined;
  }
  return {
    column: sort.column,
    direction: sort.direction,
    complete: sort.complete === true,
  };
}

function normalizeHistory(input: unknown): BrowseLocation[] {
  if (!Array.isArray(input)) {
    return [];
  }
  return input
    .filter(
      (item): item is Partial<BrowseLocation> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map(normalizeHistoryLocation)
    .filter((item): item is BrowseLocation => Boolean(item));
}

function normalizeHistoryLocation(item: Partial<BrowseLocation>): BrowseLocation | undefined {
  const connectionId = normalizeConnectionId(item.connectionId);
  const bucket = normalizeOptionalString(item.bucket);
  if (!connectionId || !bucket) {
    return undefined;
  }
  return {
    connectionId,
    bucket,
    prefix: normalizeString(item.prefix, ""),
  };
}

function normalizeTabId(value: unknown): TabId {
  return (typeof value === "string" && value.trim() ? value.trim() : crypto.randomUUID()) as TabId;
}

function normalizeConnectionId(value: unknown): ConnectionId | undefined {
  return typeof value === "string" && value.trim() ? (value.trim() as ConnectionId) : undefined;
}

function normalizeOptionalTabId(value: unknown): TabId | undefined {
  return typeof value === "string" && value.trim() ? (value.trim() as TabId) : undefined;
}

function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function normalizeString(value: unknown, fallback: string): string {
  return typeof value === "string" ? value : fallback;
}

function normalizeBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return [
    ...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0)),
  ];
}

function isSortColumn(value: unknown): value is SortColumn {
  return (
    value === "name" ||
    value === "type" ||
    value === "size" ||
    value === "lastModified" ||
    value === "storageClass"
  );
}

function isSortDirection(value: unknown): value is SortDirection {
  return value === "asc" || value === "desc";
}
