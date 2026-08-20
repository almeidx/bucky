import { vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  OperationId,
  OperationReport,
  TabId,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type {
  DialogState,
  DialogStateUpdater,
  UploadDialogState,
} from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createUploadActionRunner, type UploadActionRunnerApi } from "./uploadActionRunner.js";

export const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "configs/",
};

export type ChooseUploadPaths = UploadActionRunnerApi["chooseUploadPaths"];
export type StartUpload = UploadActionRunnerApi["startUpload"];

export function createHarness(
  options: {
    activeTab?: BrowseTabState;
    api?: Partial<UploadActionRunnerApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
    page?: ObjectPageState;
  } = {},
) {
  const activeTab = "activeTab" in options ? options.activeTab : tab();
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page = options.page ?? objectPage();
  const api = {
    chooseUploadPaths: vi.fn<ChooseUploadPaths>(async () => [
      { path: "/tmp/new.json", kind: "file" },
    ]),
    startUpload: vi.fn<StartUpload>(async () => operationReport()),
    ...options.api,
  };
  const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(
    options.latestActiveTab ?? (() => activeTab),
  );
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const actions = createUploadActionRunner({
    activeTab,
    api,
    latestActiveTab,
    latestDialog: () => dialog,
    setDialog,
    setObjectPage,
  });

  return {
    actions,
    api,
    get dialog() {
      return dialog;
    },
    latestActiveTab,
    get page() {
      return page;
    },
    setDialog,
    setObjectPage,
  };
}

export function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "configs/",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    ...overrides,
  };
}

export function uploadDialog(overrides: Partial<UploadDialogState> = {}): UploadDialogState {
  return {
    kind: "upload",
    entries: [{ path: "/tmp/new.json", kind: "file" }],
    source,
    prefix: "configs/",
    conflictPolicy: "overwrite",
    ...overrides,
  };
}

export function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:configs/app.json",
        type: "object",
        key: "configs/app.json",
        displayName: "app.json",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded configs.",
    fullyLoaded: true,
  };
}

export function operationReport(): OperationReport {
  return {
    id: "op-upload" as OperationId,
    kind: "upload",
    status: "queued",
    createdAt: "2026-06-21T12:00:00.000Z",
    updatedAt: "2026-06-21T12:00:00.000Z",
    summary: "Upload queued.",
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
