import { vi } from "vitest";
import type { BrowseTabState, ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { OptionalConnectionUpdater } from "../../state/appUiStore.js";
import {
  createConnectionEditorActions,
  type ConnectionEditorActionRunnerOptions,
  type ConnectionEditorApi,
} from "./connectionEditorActionRunner.js";
import {
  activeTab,
  connectionMetadata,
  rendererSnapshot,
  validation,
} from "./connectionEditorActionRunnerTestFixtures.js";

export type CreateConnection = ConnectionEditorApi["createConnection"];
export type UpdateConnection = ConnectionEditorApi["updateConnection"];
export type TestConnection = ConnectionEditorApi["testConnection"];
export type Snapshot = ConnectionEditorApi["snapshot"];
type LoadBuckets = ConnectionEditorActionRunnerOptions["loadBuckets"];

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<ConnectionEditorApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
  } = {},
) {
  const active = "activeTab" in options ? options.activeTab : activeTab();
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = objectPage();
  let testingConnectionId: ConnectionId | undefined;
  const appliedSnapshots: RendererSnapshot[] = [];
  const api = {
    createConnection: vi.fn<CreateConnection>(async () => rendererSnapshot([connectionMetadata()])),
    snapshot: vi.fn<Snapshot>(async () => rendererSnapshot([connectionMetadata()], active)),
    testConnection: vi.fn<TestConnection>(async () => validation),
    updateConnection: vi.fn<UpdateConnection>(async () => rendererSnapshot([connectionMetadata()])),
    ...options.api,
  };
  const applyConfigSnapshot = vi.fn<(next: RendererSnapshot) => void>((next) => {
    appliedSnapshots.push(next);
  });
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => active),
  );
  const loadBuckets = vi.fn<LoadBuckets>(async () => undefined);
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const setTestingConnectionId = vi.fn<(update: OptionalConnectionUpdater) => void>((update) => {
    testingConnectionId = typeof update === "function" ? update(testingConnectionId) : update;
  });
  const actions = createConnectionEditorActions({
    activeTab: active,
    api,
    applyConfigSnapshot,
    latestDialog: () => dialog,
    latestActiveTab,
    loadBuckets,
    setDialog,
    setObjectPage,
    setTestingConnectionId,
  } satisfies ConnectionEditorActionRunnerOptions);

  return {
    actions,
    api,
    appliedSnapshots,
    get dialog() {
      return dialog;
    },
    loadBuckets,
    get page() {
      return page;
    },
    setDialog,
    setTestingConnectionId,
    get testingConnectionId() {
      return testingConnectionId;
    },
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}
