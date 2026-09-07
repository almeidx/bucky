import { describe, expect, it, vi } from "vitest";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import {
  selectionContextMenuAction,
  type SelectionContextMenuActionHandlers,
} from "./selectionContextMenuActions.js";
import {
  buildSelectionContextMenuModel,
  type SelectionContextMenuItem,
} from "./selectionContextMenuModel.js";

describe("selectionContextMenuModel", () => {
  it("builds base selection and copy sections for prefix selections", () => {
    expect(sectionIds(buildSelectionContextMenuModel([row("prefix:configs/", "prefix")]))).toEqual([
      ["open-new-tab"],
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["calculate-size"],
      ["delete"],
    ]);
  });

  it("adds object-only actions for single non-prefix rows", () => {
    const model = buildSelectionContextMenuModel([row("object:manifest.json", "object")]);

    expect(model.singleObject?.key).toBe("manifest.json");
    expect(sectionIds(model)).toEqual([
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris", "copy-public-url"],
      ["preview", "tags", "metadata", "presign"],
      ["delete"],
    ]);
    expect(model.sections[2]).toEqual([
      { id: "preview", label: "Preview", objectKey: "manifest.json" },
      { id: "tags", label: "Edit Tags", objectKey: "manifest.json" },
      { id: "metadata", label: "Rewrite metadata", objectKey: "manifest.json" },
      { id: "presign", label: "Create Presigned URL", objectKey: "manifest.json" },
    ]);
  });

  it("exposes one pending download item and disables both download actions", () => {
    const model = buildSelectionContextMenuModel([row("object:manifest.json", "object")], {
      downloadPending: true,
    });

    expect(model.sections[0]?.slice(0, 2)).toEqual([
      { id: "download", label: "Download", disabledReason: "Preparing…", pending: true },
      { id: "download-options", label: "Download Options", disabled: true },
    ]);
  });

  it("treats single folder markers as object-key actions", () => {
    const model = buildSelectionContextMenuModel([row("folder-marker:logs/", "folder-marker")]);

    expect(model.singleObject?.key).toBe("logs/");
    expect(sectionIds(model)[2]).toEqual(["preview", "tags", "metadata", "presign"]);
    expect(sectionIds(model)[3]).toEqual(["delete"]);
  });

  it("omits object-only and folder-size actions for multi-object selections", () => {
    const model = buildSelectionContextMenuModel([
      row("object:manifest.json", "object"),
      row("object:README.md", "object"),
    ]);

    expect(model.singleObject).toBeUndefined();
    expect(sectionIds(model)).toEqual([
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["delete"],
    ]);
  });

  it("adds folder-size actions for multi-row selections containing prefixes", () => {
    const model = buildSelectionContextMenuModel([
      row("prefix:configs/", "prefix"),
      row("object:manifest.json", "object"),
      row("prefix:volumes/", "prefix"),
    ]);

    expect(model.singleObject).toBeUndefined();
    expect(sectionIds(model)).toEqual([
      ["download", "download-options", "rename", "copy-remote"],
      ["copy-keys", "copy-uris"],
      ["calculate-size"],
      ["delete"],
    ]);
    expect(itemsFromModel(model).find((item) => item.id === "calculate-size")?.label).toBe(
      "Calculate Folder Sizes",
    );
    expect(itemsFromModel(model).find((item) => item.id === "copy-uris")?.disabledReason).toBe(
      "Bucket required.",
    );
  });
});

describe("selectionContextMenuAction", () => {
  it("maps selection items to their handlers", () => {
    const handlers = createHandlers();

    runAll(items([row("prefix:logs/", "prefix")]), handlers);

    expect(handlers.onOpenNewTab).toHaveBeenCalledWith("logs/");
    expect(handlers.onDownload).toHaveBeenCalledOnce();
    expect(handlers.onDownloadOptions).toHaveBeenCalledOnce();
    expect(handlers.onRename).toHaveBeenCalledOnce();
    expect(handlers.onCopyRemote).toHaveBeenCalledOnce();
    expect(handlers.onDelete).toHaveBeenCalledOnce();
    expect(handlers.onCopyKeys).toHaveBeenCalledOnce();
    expect(handlers.onCopyUris).toHaveBeenCalledOnce();
    expect(handlers.onCalculateSize).toHaveBeenCalledOnce();
  });

  it("maps object-only items to keyed handlers", () => {
    const handlers = createHandlers();

    runAll(items([row("object:logs/app.json", "object")]), handlers);

    expect(handlers.onPreview).toHaveBeenCalledWith("logs/app.json");
    expect(handlers.onTags).toHaveBeenCalledWith("logs/app.json");
    expect(handlers.onMetadata).toHaveBeenCalledWith("logs/app.json");
    expect(handlers.onPresign).toHaveBeenCalledWith("logs/app.json");
  });
});

function row(id: string, type: RowType): ObjectRow {
  const key = id.slice(id.indexOf(":") + 1);
  return {
    displayName: key.replace(/\/$/u, "") || key,
    id,
    key,
    type,
  };
}

function sectionIds(model: ReturnType<typeof buildSelectionContextMenuModel>): string[][] {
  return model.sections.map((section) => section.map((item) => item.id));
}

function items(selectedRows: readonly ObjectRow[]): SelectionContextMenuItem[] {
  return buildSelectionContextMenuModel(selectedRows).sections.flat();
}

function itemsFromModel(
  model: ReturnType<typeof buildSelectionContextMenuModel>,
): SelectionContextMenuItem[] {
  return model.sections.flat();
}

function runAll(
  menuItems: readonly SelectionContextMenuItem[],
  handlers: SelectionContextMenuActionHandlers,
): void {
  for (const item of menuItems) {
    selectionContextMenuAction(item, handlers)();
  }
}

function createHandlers(): SelectionContextMenuActionHandlers {
  return {
    onCalculateSize: vi.fn<() => void>(),
    onCopyKeys: vi.fn<() => void>(),
    onCopyRemote: vi.fn<() => void>(),
    onCopyPublicUrl: vi.fn<() => void>(),
    onCopyUris: vi.fn<() => void>(),
    onDelete: vi.fn<() => void>(),
    onDownload: vi.fn<() => void>(),
    onDownloadOptions: vi.fn<() => void>(),
    onMetadata: vi.fn<(key: string) => void>(),
    onOpenNewTab: vi.fn<(prefix: string) => void>(),
    onPresign: vi.fn<(key: string) => void>(),
    onPreview: vi.fn<(key: string) => void>(),
    onRename: vi.fn<() => void>(),
    onTags: vi.fn<(key: string) => void>(),
  };
}
