import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type {
  DialogState,
  DialogStateUpdater,
  UploadDialogState,
} from "../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  STALE_UPLOAD_TARGET_STATUS,
  closeStaleUploadDialog,
  closeStaleUploadDialogFor,
  createUploadStaleGuards,
} from "./uploadStaleGuards.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "configs/",
};

describe("uploadStaleGuards", () => {
  it("leaves active upload dialogs untouched", () => {
    const state = guardState({ activeTab: tab() });
    const guards = createUploadStaleGuards(state.options);

    expect(guards.closeStaleUploadDialog(source)).toBe(false);
    expect(guards.closeStaleUploadDialogFor(uploadDialog())).toBe(false);
    expect(state.dialog).toEqual(uploadDialog());
    expect(state.objectPage).toEqual(objectPage());
  });

  it("closes matching stale upload dialogs by source and shows stale status", () => {
    const state = guardState({ activeTab: tab({ prefix: "other/" }) });
    const guards = createUploadStaleGuards(state.options);

    expect(guards.closeStaleUploadDialog(source)).toBe(true);
    expect(state.dialog).toEqual({ kind: "none" });
    expect(state.objectPage).toEqual({
      ...objectPage(),
      status: STALE_UPLOAD_TARGET_STATUS,
    });
  });

  it("preserves unrelated dialogs while reporting stale source changes", () => {
    const unrelatedDialog = uploadDialog({
      source: { ...source, bucket: "logs" },
    });
    const state = guardState({
      activeTab: tab({ bucket: "logs" }),
      dialog: unrelatedDialog,
    });
    const guards = createUploadStaleGuards(state.options);

    expect(guards.closeStaleUploadDialog(source)).toBe(true);
    expect(state.dialog).toEqual(unrelatedDialog);
    expect(state.objectPage.status).toBe(STALE_UPLOAD_TARGET_STATUS);
  });

  it("closes exact stale upload dialogs and keeps changed dialogs open", () => {
    const state = guardState({ activeTab: undefined });
    const guards = createUploadStaleGuards(state.options);

    expect(guards.closeStaleUploadDialogFor(uploadDialog())).toBe(true);
    expect(state.dialog).toEqual({ kind: "none" });

    const changedDialog = uploadDialog({ conflictPolicy: "skip" });
    const changedState = guardState({ activeTab: undefined, dialog: changedDialog });
    expect(
      createUploadStaleGuards(changedState.options).closeStaleUploadDialogFor(uploadDialog()),
    ).toBe(true);
    expect(changedState.dialog).toEqual(changedDialog);
    expect(changedState.objectPage.status).toBe(STALE_UPLOAD_TARGET_STATUS);
  });

  it("keeps compatibility free functions wired to the factory behavior", () => {
    const state = guardState({ activeTab: undefined });

    expect(closeStaleUploadDialog(source, state.options)).toBe(true);
    expect(state.dialog).toEqual({ kind: "none" });

    const nextState = guardState({ activeTab: undefined });
    expect(closeStaleUploadDialogFor(uploadDialog(), nextState.options)).toBe(true);
    expect(nextState.dialog).toEqual({ kind: "none" });
  });
});

function guardState({
  activeTab,
  dialog = uploadDialog(),
}: {
  activeTab?: BrowseTabState;
  dialog?: DialogState;
}) {
  const state = {
    dialog,
    objectPage: objectPage(),
  };
  return {
    get dialog(): DialogState {
      return state.dialog;
    },
    get objectPage(): ObjectPageState {
      return state.objectPage;
    },
    options: {
      latestActiveTab: () => activeTab,
      setDialog(update: DialogStateUpdater): void {
        state.dialog = typeof update === "function" ? update(state.dialog) : update;
      },
      setObjectPage(update: ObjectPageUpdater): void {
        state.objectPage = typeof update === "function" ? update(state.objectPage) : update;
      },
    },
  };
}

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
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

function uploadDialog(overrides: Partial<UploadDialogState> = {}): UploadDialogState {
  return {
    kind: "upload",
    source,
    entries: [{ path: "/tmp/site", kind: "directory" }],
    prefix: "configs/",
    conflictPolicy: "overwrite",
    ...overrides,
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Loaded configs.",
    fullyLoaded: true,
  };
}
