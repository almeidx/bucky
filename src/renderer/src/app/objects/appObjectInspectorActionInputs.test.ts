import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
  RendererSnapshot,
  TabId,
} from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { ObjectDetailsRequestState } from "../../state/requestLifecycleStore.js";
import type { AppObjectActionsOptions } from "./appObjectActionTypes.js";
import { buildObjectInspectorPanelActionsOptions } from "./appObjectInspectorActionInputs.js";
import {
  buildOperationDeleteOptions,
  buildOperationRenameOptions,
} from "./appObjectOperationActionInputs.js";
import type {
  AppObjectOperationActions,
  AppObjectOperationActionsOptions,
} from "./appObjectOperationActionTypes.js";

const objectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
};

const otherRow: ObjectRow = { ...objectRow, id: "object:README.md", key: "README.md" };

const activeTab: BrowseTabState = {
  id: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "example-backups",
  prefix: "docs/",
  filterText: "",
  selectedKeys: [objectRow.key],
  selectedRowIds: [objectRow.id],
  loaded: true,
  historyBack: [],
  historyForward: [],
};

const objectDetails: HeadObjectDetails = {
  bucket: "example-backups",
  key: objectRow.key,
  escapedKey: objectRow.key,
  s3Uri: `s3://example-backups/${objectRow.key}`,
  metadata: {},
};

const pendingRequest: ObjectDetailsRequestState = {
  bucket: activeTab.bucket!,
  connectionId: activeTab.connectionId!,
  key: objectRow.key,
  requestId: 2,
  status: "loading",
};

describe("app object inspector action input builder", () => {
  it.each([
    {
      name: "surfaces details matching the single selected row",
      selectedRows: [objectRow],
      details: objectDetails,
      request: undefined,
      expected: objectDetails,
    },
    {
      name: "keeps boot-state inspector absence explicit",
      selectedRows: [objectRow],
      details: undefined,
      request: undefined,
      expected: undefined,
    },
    {
      name: "withholds details that do not match the current selection",
      selectedRows: [otherRow],
      details: objectDetails,
      request: undefined,
      expected: undefined,
    },
    {
      name: "withholds matching details while they are being refreshed",
      selectedRows: [objectRow],
      details: objectDetails,
      request: pendingRequest,
      expected: undefined,
    },
  ])("$name", ({ selectedRows, details, request, expected }) => {
    const input = buildObjectInspectorPanelActionsOptions(
      objectOptions(),
      objectOperationActions(),
      activeTab,
      selectedRows,
      details,
      request,
    );

    expect(input.inspector).toBe(expected);
  });
});

describe("app object operation action input builders", () => {
  it("routes the object context menu closer to rename and the global one to delete", () => {
    const options = operationOptions();

    expect(buildOperationDeleteOptions(options).closeContextMenus).toBe(
      options.contextMenuActions.closeContextMenus,
    );
    expect(buildOperationRenameOptions(options).closeContextMenu).toBe(
      options.contextMenuActions.closeContextMenu,
    );
  });
});

function objectOperationActions(): Pick<
  AppObjectOperationActions,
  "openRenameDialog" | "requestDelete"
> {
  return {
    openRenameDialog: asyncMock(),
    requestDelete: asyncMock(),
  };
}

function operationOptions(): AppObjectOperationActionsOptions {
  const dialog: DialogState = { kind: "none" };
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    contextMenuActions: {
      closeContextMenu: vi.fn<() => void>(),
      closeContextMenus: vi.fn<() => void>(),
    },
    focusActions: {
      setFocusedRowId: vi.fn<() => void>(),
      setSelectedIndexAnchor: vi.fn<() => void>(),
    },
    objectDetailsActions: {
      clearDeletedPreviewState: vi.fn<() => void>(),
      renamePreviewKey: vi.fn<() => void>(),
    },
    setters: {
      setDialog: vi.fn<(update: DialogStateUpdater) => void>(),
      setInspector: vi.fn<(update: ObjectDetailsUpdater<HeadObjectDetails>) => void>(),
      setObjectPage: vi.fn<(update: ObjectPageUpdater) => void>(),
    },
    snapshotActions: {
      applySnapshot: vi.fn<(next: RendererSnapshot) => void>(),
      latestActiveTab: vi.fn<() => BrowseTabState | undefined>(),
      latestSnapshot: vi.fn<() => RendererSnapshot | undefined>(),
    },
    state: {
      activeTab,
      dialog,
      inspector: objectDetails,
      page: objectPage(),
      selectedRows: [objectRow],
    },
  };
}

function objectOptions(): AppObjectActionsOptions {
  const operation = operationOptions();
  return {
    api: operation.api,
    clipboardActions: {
      copyBucketName: asyncMock(),
      copyInspectorRawKey: asyncMock(),
      copyInspectorS3Uri: asyncMock(),
      copySelection: asyncMock(),
    },
    contextMenuActions: operation.contextMenuActions,
    focusActions: operation.focusActions,
    objectDetailsActions: {
      ...operation.objectDetailsActions,
      loadInspector: asyncMock(),
      openMetadataDialog: asyncMock(),
      openPresignDialog: asyncMock(),
      openTagsDialog: asyncMock(),
      previewObject: asyncMock(),
    },
    requestDownload: asyncMock(),
    setters: operation.setters,
    snapshotActions: operation.snapshotActions,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [objectRow],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

function asyncMock(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}
