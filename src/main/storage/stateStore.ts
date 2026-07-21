import { chmod, readFile, rename, writeFile } from "node:fs/promises";
import { createDefaultTab, defaultState } from "../../shared/model.js";
import type { AppState, BrowseTabState, OperationReport, TabId } from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { mergeRecentReports, operationReportsEqual } from "../reports/reportPersistence.js";
import {
  normalizeLayout,
  normalizeOptionalTabId,
  normalizeRuntimeTab,
  normalizeState,
} from "./stateStoreNormalization.js";

export class StateStore {
  private saveQueue: Promise<void> = Promise.resolve();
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
    const payload = JSON.stringify(this.state, null, 2);
    const pending = this.saveQueue.then(() => this.writeState(payload));
    this.saveQueue = pending.catch(() => undefined);
    await pending;
  }

  private async writeState(payload: string): Promise<void> {
    const tmp = `${this.paths.stateFile}.tmp`;
    await writeFile(tmp, payload, { mode: 0o600 });
    await chmod(tmp, 0o600);
    await rename(tmp, this.paths.stateFile);
  }

  async updateTab(tab: BrowseTabState): Promise<AppState> {
    const next = normalizeRuntimeTab(tab);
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
