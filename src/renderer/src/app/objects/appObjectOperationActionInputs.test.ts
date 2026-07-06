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
import {
  buildOperationDeleteOptions,
  buildOperationMetadataOptions,
  buildOperationPresignOptions,
  buildOperationRenameOptions,
  buildOperationTagOptions,
} from "./appObjectOperationActionInputs.js";
import type { AppObjectOperationActionsOptions } from "./useAppObjectOperationActions.js";

describe("app object operation action input builders", () => {
  it("projects dialog action inputs for presign, tags, and metadata", () => {
    const options = operationOptions();

    const presignInput = buildOperationPresignOptions(options);
    const tagInput = buildOperationTagOptions(options);
    const metadataInput = buildOperationMetadataOptions(options);

    for (const input of [presignInput, tagInput, metadataInput]) {
      expect(input.api).toBe(options.api);
      expect(input.dialog).toBe(options.state.dialog);
      expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
      expect(input.setDialog).toBe(options.setters.setDialog);
      expect(input.setObjectPage).toBe(options.setters.setObjectPage);
    }
  });

  it("projects object delete inputs from operation options", () => {
    const options = operationOptions();

    const input = buildOperationDeleteOptions(options);

    expect(input.activeTab).toBe(options.state.activeTab);
    expect(input.api).toBe(options.api);
    expect(input.dialog).toBe(options.state.dialog);
    expect(input.inspector).toBe(options.state.inspector);
    expect(input.page).toBe(options.state.page);
    expect(input.selectedRows).toBe(options.state.selectedRows);
    expect(input.applySnapshot).toBe(options.snapshotActions.applySnapshot);
    expect(input.clearDeletedPreviewState).toBe(
      options.objectDetailsActions.clearDeletedPreviewState,
    );
    expect(input.closeContextMenus).toBe(options.contextMenuActions.closeContextMenus);
    expect(input.focusActions).toBe(options.focusActions);
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(input.setDialog).toBe(options.setters.setDialog);
    expect(input.setInspector).toBe(options.setters.setInspector);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
  });

  it("projects object rename inputs from operation options", () => {
    const options = operationOptions();

    const input = buildOperationRenameOptions(options);

    expect(input.activeTab).toBe(options.state.activeTab);
    expect(input.api).toBe(options.api);
    expect(input.dialog).toBe(options.state.dialog);
    expect(input.focusActions).toBe(options.focusActions);
    expect(input.page).toBe(options.state.page);
    expect(input.selectedRows).toBe(options.state.selectedRows);
    expect(input.applySnapshot).toBe(options.snapshotActions.applySnapshot);
    expect(input.closeContextMenu).toBe(options.contextMenuActions.closeContextMenu);
    expect(input.latestActiveTab).toBe(options.snapshotActions.latestActiveTab);
    expect(input.latestSnapshot).toBe(options.snapshotActions.latestSnapshot);
    expect(input.renamePreviewKey).toBe(options.objectDetailsActions.renamePreviewKey);
    expect(input.setDialog).toBe(options.setters.setDialog);
    expect(input.setInspector).toBe(options.setters.setInspector);
    expect(input.setObjectPage).toBe(options.setters.setObjectPage);
  });
});

function operationOptions(): AppObjectOperationActionsOptions {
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
      inspector: {
        bucket: "example-backups",
        key: objectRow.key,
        escapedKey: objectRow.key,
        s3Uri: `s3://example-backups/${objectRow.key}`,
        metadata: {},
      },
      page: objectPage(),
      selectedRows: [objectRow],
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

function objectPage(): ObjectPageState {
  return {
    rows: [objectRow],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}
