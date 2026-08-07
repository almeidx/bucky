import { describe, expect, it } from "vitest";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../shared/types.js";
import { INITIAL_OBJECT_PAGE_STATE } from "../../state/objectPageStore.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";
import {
  activatingTabObjectPageState,
  activatedTabShellObjectPageState,
  activateTabFailureStatus,
  isStaleActivationResponse,
  staleTabActivationObjectPageState,
} from "./tabLifecycleActivationState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const row: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

describe("tabLifecycleActivationState", () => {
  it("formats activation failures for object-page status", () => {
    expect(activateTabFailureStatus(new Error("State store unavailable."))).toBe(
      "Activate tab failed: State store unavailable.",
    );
  });

  it("detects stale activation responses from source and returned state", () => {
    const target = tab({ bucket: "example-backups" });
    const source = {
      tabId: target.id,
      connectionId,
      bucket: "example-backups",
      prefix: "",
    };

    expect(
      isStaleActivationResponse({
        activeTab: tab({ bucket: "example-backups" }),
        source,
        state: appState(target),
        target,
      }),
    ).toBe(false);
    expect(
      isStaleActivationResponse({
        activeTab: tab({ bucket: "logs" }),
        source,
        state: appState(target),
        target,
      }),
    ).toBe(true);
    expect(
      isStaleActivationResponse({
        activeTab: tab({ bucket: "example-backups" }),
        source,
        state: appState(tab({ bucket: "logs" })),
        target,
      }),
    ).toBe(true);
  });

  it("accepts the target snapshot arriving before the activation promise settles", () => {
    const sourceTab = tab({
      bucket: undefined,
      connectionId: undefined,
      id: "tab-source" as TabId,
    });
    const target = tab({ id: "tab-target" as TabId });

    expect(
      isStaleActivationResponse({
        activeTab: target,
        source: {
          tabId: sourceTab.id,
          connectionId: sourceTab.connectionId,
          bucket: sourceTab.bucket,
          prefix: sourceTab.prefix,
        },
        state: appState(target),
        target,
      }),
    ).toBe(false);
  });

  it("builds stale and activated shell object-page states", () => {
    const current = {
      ...INITIAL_OBJECT_PAGE_STATE,
      loading: true,
      rows: [row],
      status: "Activating tab.",
    };

    expect(staleTabActivationObjectPageState(current)).toEqual({
      ...current,
      loading: false,
      status: STALE_TAB_ACTIVATION_STATUS,
    });
    expect(activatingTabObjectPageState()).toEqual({
      fullyLoaded: false,
      isTruncated: false,
      loading: true,
      rows: [],
      status: "Loading prefix.",
    });
    expect(activatedTabShellObjectPageState(tab({ connectionId: undefined })).status).toBe(
      "Choose a connection.",
    );
    expect(activatedTabShellObjectPageState(tab({ bucket: undefined })).status).toBe(
      "Choose a bucket.",
    );
    expect(activatedTabShellObjectPageState(tab({ bucket: "example-backups" })).status).toBe(
      "Refresh to load.",
    );
  });
});

function appState(activeTab: BrowseTabState): AppState {
  return {
    activeTabId: activeTab.id,
    layout: {
      diagnosticsOpen: false,
      inspectorOpen: false,
      transferDrawerOpen: false,
    },
    recentReports: [],
    schemaVersion: 1,
    tabs: [activeTab],
  };
}

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: tabId,
    loaded: false,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}
