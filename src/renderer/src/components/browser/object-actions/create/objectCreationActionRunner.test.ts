/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, NormalizedError, ObjectRow } from "../../../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageState, ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import {
  createObjectCreationActionRunner,
  type ObjectCreationActionRunnerOptions,
  type ObjectCreationApi,
} from "./objectCreationActionRunner.js";

const tab = {
  id: "tab-1",
  connectionId: "connection-1",
  bucket: "example-backups",
  prefix: "docs/",
} as BrowseTabState;

describe("objectCreationActionRunner", () => {
  it("opens a captured creation source after dismissing menus", () => {
    const harness = createHarness();

    harness.actions.openCreateObjectDialog("folder");

    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({
      kind: "create-object",
      objectKind: "folder",
      name: "",
      source: {
        tabId: tab.id,
        connectionId: tab.connectionId,
        bucket: tab.bucket,
        prefix: tab.prefix,
      },
    });
  });

  it("creates with an atomic cancel policy and inserts the returned row immediately", async () => {
    const dialog = createDialog("notes", "folder");
    const row = objectRow("prefix", "docs/notes/");
    const harness = createHarness({ dialog, api: { createObject: vi.fn(async () => row) } });

    await harness.actions.confirmCreateObject();

    expect(harness.api.createObject).toHaveBeenCalledWith({
      connectionId: tab.connectionId!,
      bucket: tab.bucket,
      prefix: "docs/",
      name: "notes",
      kind: "folder",
      conflictPolicy: "cancel",
    });
    expect(harness.page.rows).toContainEqual(row);
    expect(harness.page.status).toBe("Created folder “notes”.");
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("reports invalid and already-loaded names without calling the API", async () => {
    const invalid = createHarness({ dialog: createDialog("nested/name", "text-file") });
    await invalid.actions.confirmCreateObject();
    expect(invalid.api.createObject).not.toHaveBeenCalled();
    expect(invalid.dialog).toMatchObject({
      kind: "create-object",
      error: "Names cannot contain a slash.",
    });

    const duplicate = createHarness({
      dialog: createDialog("existing.txt", "text-file"),
      rows: [objectRow("object", "docs/existing.txt")],
    });
    await duplicate.actions.confirmCreateObject();
    expect(duplicate.api.createObject).not.toHaveBeenCalled();
    expect(duplicate.dialog).toMatchObject({
      kind: "create-object",
      error: "A file named “existing.txt” already exists in this location.",
    });
  });

  it("keeps provider conflicts in the dialog and preserves the current rows", async () => {
    const conflict = {
      category: "precondition-failed",
      title: "Name already exists",
      message: "A file named “notes.txt” already exists in this location.",
      hint: "Choose a different name.",
    } satisfies NormalizedError;
    const harness = createHarness({
      dialog: createDialog("notes.txt", "text-file"),
      api: { createObject: vi.fn(async () => Promise.reject(conflict)) },
    });
    const originalRows = harness.page.rows;

    await harness.actions.confirmCreateObject();

    expect(harness.dialog).toMatchObject({ kind: "create-object", error: conflict.message });
    expect(harness.page.rows).toEqual(originalRows);
    expect(harness.page.status).toBe(conflict.message);
  });

  it("does not create or insert into a tab whose captured location became stale", async () => {
    const staleTab = { ...tab, prefix: "other/" } as BrowseTabState;
    const beforeRequest = createHarness({
      dialog: createDialog("notes", "folder"),
      latestActiveTab: () => staleTab,
    });

    await beforeRequest.actions.confirmCreateObject();

    expect(beforeRequest.api.createObject).not.toHaveBeenCalled();
    expect(beforeRequest.dialog).toEqual({ kind: "none" });
    expect(beforeRequest.page.status).toContain("Creation location changed");

    let resolveCreate: ((row: ObjectRow) => void) | undefined;
    const pending = new Promise<ObjectRow>((resolve) => {
      resolveCreate = resolve;
    });
    let active = tab;
    const afterRequest = createHarness({
      dialog: createDialog("notes", "folder"),
      latestActiveTab: () => active,
      api: { createObject: vi.fn(() => pending) },
    });
    const confirmation = afterRequest.actions.confirmCreateObject();
    active = staleTab;
    resolveCreate?.(objectRow("prefix", "docs/notes/"));
    await confirmation;

    expect(afterRequest.page.rows).toEqual([]);
    expect(afterRequest.dialog).toEqual({ kind: "none" });
  });

  it("does not close a replacement dialog at the same location after completion", async () => {
    let resolveCreate: ((row: ObjectRow) => void) | undefined;
    const pending = new Promise<ObjectRow>((resolve) => {
      resolveCreate = resolve;
    });
    const harness = createHarness({
      dialog: createDialog("first.txt", "text-file"),
      api: { createObject: vi.fn(() => pending) },
    });

    const confirmation = harness.actions.confirmCreateObject();
    harness.setDialog(createDialog("second.txt", "text-file"));
    resolveCreate?.(objectRow("object", "docs/first.txt"));
    await confirmation;

    expect(harness.dialog).toMatchObject({ kind: "create-object", name: "second.txt" });
    expect(harness.page.rows).toContainEqual(objectRow("object", "docs/first.txt"));
  });

  it("does not insert a duplicate key added while creation is pending", async () => {
    let resolveCreate: ((row: ObjectRow) => void) | undefined;
    const pending = new Promise<ObjectRow>((resolve) => {
      resolveCreate = resolve;
    });
    const harness = createHarness({
      dialog: createDialog("notes", "folder"),
      api: { createObject: vi.fn(() => pending) },
    });

    const confirmation = harness.actions.confirmCreateObject();
    harness.setObjectPage((current) => ({
      ...current,
      rows: [objectRow("object", "docs/notes/")],
    }));
    resolveCreate?.(objectRow("prefix", "docs/notes/"));
    await confirmation;

    expect(harness.page.rows).toEqual([objectRow("object", "docs/notes/")]);
    expect(harness.page.status).toBe("Created folder “notes”.");
  });
});

function createDialog(
  name: string,
  objectKind: "folder" | "text-file",
): Extract<DialogState, { kind: "create-object" }> {
  return {
    kind: "create-object",
    objectKind,
    name,
    source: {
      tabId: tab.id,
      connectionId: tab.connectionId!,
      bucket: tab.bucket ?? "",
      prefix: tab.prefix,
    },
  };
}

function objectRow(type: "object" | "prefix", key: string): ObjectRow {
  return {
    id: `${type}:${key}`,
    type,
    key,
    displayName: key.split("/").filter(Boolean).at(-1) ?? key,
    size: 0,
  };
}

function createHarness(
  options: {
    api?: Partial<ObjectCreationApi>;
    dialog?: DialogState;
    latestActiveTab?: () => BrowseTabState | undefined;
    rows?: ObjectRow[];
  } = {},
) {
  let dialog = options.dialog ?? ({ kind: "none" } satisfies DialogState);
  let page: ObjectPageState = {
    rows: options.rows ?? [],
    loading: false,
    isTruncated: false,
    fullyLoaded: true,
    status: "Ready.",
  };
  const api = {
    createObject: vi.fn<ObjectCreationApi["createObject"]>(async (request) =>
      objectRow(
        request.kind === "folder" ? "prefix" : "object",
        `${request.prefix}${request.name}${request.kind === "folder" ? "/" : ""}`,
      ),
    ),
    ...options.api,
  };
  const setDialog = vi.fn<(update: DialogStateUpdater) => void>((update) => {
    dialog = typeof update === "function" ? update(dialog) : update;
  });
  const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
    page = typeof update === "function" ? update(page) : update;
  });
  const closeContextMenus = vi.fn<() => void>();
  const actions = createObjectCreationActionRunner({
    activeTab: tab,
    api,
    closeContextMenus,
    latestDialog: () => dialog,
    latestActiveTab: options.latestActiveTab ?? (() => tab),
    page,
    setDialog,
    setObjectPage,
  } satisfies ObjectCreationActionRunnerOptions);

  return {
    actions,
    api,
    closeContextMenus,
    get dialog() {
      return dialog;
    },
    get page() {
      return page;
    },
    setDialog,
    setObjectPage,
  };
}
