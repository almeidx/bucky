/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type { AppState, BrowseTabState, ConnectionId, TabId } from "../../../../../shared/types.js";
import type { ConnectionSelectionSource } from "../../../state/dialogSources.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  createViewStateActions,
  type ViewStateActionRunnerOptions,
  type ViewStateApi,
} from "./viewStateActionRunner.js";

export const tabId = "tab-1" as TabId;
export const connectionId = "connection-1" as ConnectionId;

type UpdateTab = ViewStateApi["updateTab"];

export function createViewStateHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<ViewStateApi>;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let page = objectPage();
  const appliedStates: AppState[] = [];
  const api = {
    updateTab: vi.fn<UpdateTab>(async (tab) => appState(tab)),
    ...options.api,
  };
  const applyTabState = vi.fn<(state: AppState) => void>((state) => {
    appliedStates.push(state);
  });
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createViewStateActions({
    activeTab: active,
    api,
    applyTabState,
    latestActiveTab,
    setObjectPage,
  } satisfies ViewStateActionRunnerOptions);

  return {
    actions,
    api,
    appliedStates,
    get page() {
      return page;
    },
  };
}

export const source: ConnectionSelectionSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "reports/",
};

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "reports/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function appState(tab: BrowseTabState): AppState {
  return {
    schemaVersion: 1,
    activeTabId: tab.id,
    tabs: [tab],
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: true,
    },
    recentReports: [],
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Ready.",
    fullyLoaded: false,
  };
}
