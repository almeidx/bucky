import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  ConnectionId,
  HeadObjectDetails,
  ObjectRow,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { AppObjectActionsOptions } from "./appObjectActionTypes.js";
import { buildObjectInspectorPanelActionsOptions } from "./appObjectInspectorActionInputs.js";
import type { AppObjectOperationActions } from "./appObjectOperationActionTypes.js";

describe("app object inspector action input builder", () => {
  it("projects inspector panel inputs from object and operation actions", () => {
    const options = objectOptions();
    const operationActions = objectOperationActions();

    const input = buildObjectInspectorPanelActionsOptions(
      options,
      operationActions,
      activeTab,
      [objectRow],
      objectDetails,
      undefined,
    );

    expect(input.inspector).toBe(objectDetails);
    expect(input.copyBucketName).toBe(options.clipboardActions.copyBucketName);
    expect(input.copyInspectorRawKey).toBe(options.clipboardActions.copyInspectorRawKey);
    expect(input.copyInspectorS3Uri).toBe(options.clipboardActions.copyInspectorS3Uri);
    expect(input.copySelection).toBe(options.clipboardActions.copySelection);
    expect(input.loadInspector).toBe(options.objectDetailsActions.loadInspector);
    expect(input.openMetadataDialog).toBe(options.objectDetailsActions.openMetadataDialog);
    expect(input.openPresignDialog).toBe(options.objectDetailsActions.openPresignDialog);
    expect(input.openRenameDialog).toBe(operationActions.openRenameDialog);
    expect(input.openTagsDialog).toBe(options.objectDetailsActions.openTagsDialog);
    expect(input.previewObject).toBe(options.objectDetailsActions.previewObject);
    expect(input.requestDelete).toBe(operationActions.requestDelete);
    expect(input.requestDownload).toBe(options.requestDownload);
  });

  it("keeps boot-state inspector absence explicit", () => {
    const input = buildObjectInspectorPanelActionsOptions(
      objectOptions(),
      objectOperationActions(),
      activeTab,
      [objectRow],
      undefined,
      undefined,
    );

    expect(input.inspector).toBeUndefined();
  });

  it("withholds inspector-key actions when details do not match the current selection", () => {
    const input = buildObjectInspectorPanelActionsOptions(
      objectOptions(),
      objectOperationActions(),
      activeTab,
      [{ ...objectRow, id: "object:README.md", key: "README.md" }],
      objectDetails,
      undefined,
    );

    expect(input.inspector).toBeUndefined();
  });

  it("withholds inspector-key actions while matching details are being refreshed", () => {
    const input = buildObjectInspectorPanelActionsOptions(
      objectOptions(),
      objectOperationActions(),
      activeTab,
      [objectRow],
      objectDetails,
      {
        bucket: activeTab.bucket!,
        connectionId: activeTab.connectionId!,
        key: objectRow.key,
        requestId: 2,
        status: "loading",
      },
    );

    expect(input.inspector).toBeUndefined();
  });
});

function objectOperationActions(): Pick<
  AppObjectOperationActions,
  "openRenameDialog" | "requestDelete"
> {
  return {
    openRenameDialog: vi.fn<() => Promise<void>>(async () => undefined),
    requestDelete: vi.fn<() => Promise<void>>(async () => undefined),
  };
}

function objectOptions(): AppObjectActionsOptions {
  return {
    api: { marker: "api" } as unknown as BuckyApi,
    clipboardActions: {
      copyBucketName: vi.fn<() => Promise<void>>(async () => undefined),
      copyInspectorRawKey: vi.fn<() => Promise<void>>(async () => undefined),
      copyInspectorS3Uri: vi.fn<() => Promise<void>>(async () => undefined),
      copySelection: vi.fn<() => Promise<void>>(async () => undefined),
    },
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
      loadInspector: vi.fn<() => Promise<void>>(async () => undefined),
      openMetadataDialog: vi.fn<() => Promise<void>>(async () => undefined),
      openPresignDialog: vi.fn<() => Promise<void>>(async () => undefined),
      openTagsDialog: vi.fn<() => Promise<void>>(async () => undefined),
      previewObject: vi.fn<() => Promise<void>>(async () => undefined),
      renamePreviewKey: vi.fn<() => void>(),
    },
    requestDownload: vi.fn<() => Promise<void>>(async () => undefined),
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
  };
}

const objectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
};

const activeTab = {
  bucket: "example-backups",
  connectionId: "connection-1" as ConnectionId,
  filterText: "",
  id: "tab-1",
  loaded: true,
  prefix: "",
  selectedKeys: [objectRow.key],
  selectedRowIds: [objectRow.id],
} as BrowseTabState;

const objectDetails: HeadObjectDetails = {
  bucket: "example-backups",
  key: objectRow.key,
  escapedKey: objectRow.key,
  s3Uri: `s3://example-backups/${objectRow.key}`,
  metadata: {},
};
