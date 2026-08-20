import { afterEach, describe, expect, it, vi } from "vitest";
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
import {
  resetObjectDetails,
  setInspector,
  type ObjectDetailsUpdater,
} from "../../state/objectDetailsStore.js";
import {
  resetObjectPage,
  setObjectPage,
  type ObjectPageState,
  type ObjectPageUpdater,
} from "../../state/objectPageStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import {
  resetRequestLifecycle,
  setObjectDetailsRequest,
  type ObjectDetailsRequestState,
} from "../../state/requestLifecycleStore.js";
import type { AppObjectActionsOptions } from "./appObjectActionTypes.js";
import { buildObjectInspectorPanelActionsOptions } from "./useAppObjectActions.js";
import {
  buildOperationDeleteOptions,
  buildOperationRenameOptions,
} from "./appObjectMutationActionInputs.js";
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
  afterEach(() => {
    resetObjectDetails();
    resetObjectPage();
    resetRendererSnapshot();
    resetRequestLifecycle();
  });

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
    seedInspectorStores({ details, request, selectedRows });
    const input = buildObjectInspectorPanelActionsOptions(
      objectOptions(),
      objectOperationActions(),
    );

    expect(input.inspector()).toBe(expected);
  });

  it("resolves the inspector against the selection at call time, not build time", () => {
    seedInspectorStores({ details: objectDetails, selectedRows: [objectRow] });
    const input = buildObjectInspectorPanelActionsOptions(
      objectOptions(),
      objectOperationActions(),
    );

    expect(input.inspector()).toBe(objectDetails);

    seedInspectorStores({ details: objectDetails, selectedRows: [otherRow] });

    expect(input.inspector()).toBeUndefined();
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

function seedInspectorStores({
  details,
  request,
  selectedRows,
}: {
  details?: HeadObjectDetails;
  request?: ObjectDetailsRequestState;
  selectedRows: ObjectRow[];
}): void {
  setRendererSnapshot(
    inspectorSnapshot({
      ...activeTab,
      selectedKeys: selectedRows.map((row) => row.key),
      selectedRowIds: selectedRows.map((row) => row.id),
    }),
  );
  setObjectPage((current) => ({ ...current, rows: selectedRows }));
  setInspector(details);
  setObjectDetailsRequest(request);
}

function inspectorSnapshot(tab: BrowseTabState): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [],
    },
    state: {
      schemaVersion: 1,
      activeTabId: tab.id,
      tabs: [tab],
      layout: { inspectorOpen: true, transferDrawerOpen: false, diagnosticsOpen: false },
      recentReports: [],
    },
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
