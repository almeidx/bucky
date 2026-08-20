import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  RendererSnapshot,
  TabId,
} from "../../../../../shared/types.js";
import type { LoadAllActions } from "../../../app/load-all/useLoadAllActions.js";
import {
  resetObjectPage,
  setObjectPage,
  type ObjectPageState,
} from "../../../state/objectPageStore.js";
import {
  resetRendererSnapshot,
  setRendererSnapshot,
} from "../../../state/rendererSnapshotStore.js";
import {
  createObjectTableViewStateActions,
  type ObjectTableViewStateActions,
} from "./objectTableViewStateActions.js";
import type { ViewStateActions } from "../view-state/useViewStateActions.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

export interface ObjectTableViewStateActionMocks {
  requestLoadAll: LoadAllActions["requestLoadAll"];
  updateViewState: ViewStateActions["updateViewState"];
}

export function makeObjectTableViewStateActionMocks(): ObjectTableViewStateActionMocks {
  return {
    requestLoadAll: vi.fn<LoadAllActions["requestLoadAll"]>(),
    updateViewState: vi.fn<ViewStateActions["updateViewState"]>(async () => true),
  };
}

export function resetObjectTableViewStateActionStores(): void {
  resetObjectPage();
  resetRendererSnapshot();
}

export function setObjectTableObjectPage(overrides: Partial<ObjectPageState> = {}): void {
  setObjectPage(pageState(overrides));
}

export function setObjectTableViewStateSnapshot(tabOverrides: Partial<BrowseTabState> = {}): void {
  setRendererSnapshot(makeSnapshot(tabOverrides));
}

export function renderObjectTableViewStateActions({
  requestLoadAll,
  updateViewState,
}: ObjectTableViewStateActionMocks): {
  getActions(): ObjectTableViewStateActions | undefined;
} {
  let actions: ObjectTableViewStateActions | undefined;

  render(
    <ObjectTableViewStateActionsProbe
      requestLoadAll={requestLoadAll}
      updateViewState={updateViewState}
      onActions={(nextActions) => {
        actions = nextActions;
      }}
    />,
  );

  return {
    getActions: () => actions,
  };
}

function ObjectTableViewStateActionsProbe({
  onActions,
  requestLoadAll,
  updateViewState,
}: {
  onActions(actions: ObjectTableViewStateActions): void;
  requestLoadAll: LoadAllActions["requestLoadAll"];
  updateViewState: ViewStateActions["updateViewState"];
}): ReactElement | null {
  onActions(createObjectTableViewStateActions({ requestLoadAll, updateViewState }));
  return null;
}

function pageState(overrides: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: false,
    ...overrides,
  };
}

function makeSnapshot(tabOverrides: Partial<BrowseTabState> = {}): RendererSnapshot {
  const tab: BrowseTabState = {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: true,
    ...tabOverrides,
  };
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 1000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [
        {
          id: connectionId,
          displayName: "Local Object Store",
          provider: "aws-s3",
          endpoint: "https://s3.example.test",
          region: "us-east-1",
          addressing: "virtual",
          maskedAccessKeyId: "AKIA...TEST",
          skipTlsVerify: false,
          acceptedHttpWarning: false,
          acceptedTlsWarning: false,
          pinnedBuckets: [],
          bucketRegions: {},
          status: "verified",
          secretStorage: "keyring",
          createdAt: "2026-06-22T00:00:00.000Z",
          updatedAt: "2026-06-22T00:00:00.000Z",
        },
      ],
    },
    state: makeAppState(tab),
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: false,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}

function makeAppState(tab: BrowseTabState): AppState {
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
