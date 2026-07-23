import { describe, expect, it, vi } from "vitest";
import {
  selectionContextMenuAction,
  type SelectionContextMenuActionHandlers,
} from "./selectionContextMenuActions.js";
import type { SelectionContextMenuItem } from "./selectionContextMenuModel.js";

describe("selectionContextMenuActions", () => {
  it("maps selection items to their handlers", () => {
    const handlers = createHandlers();
    const items: SelectionContextMenuItem[] = [
      { id: "open-new-tab", label: "Open in New Tab", prefix: "logs/" },
      { id: "download", label: "Download" },
      { id: "download-options", label: "Download Options" },
      { id: "rename", label: "Rename or Move" },
      { id: "copy-remote", label: "Copy to Prefix" },
      { id: "delete", label: "Delete" },
      { id: "copy-keys", label: "Copy Keys" },
      { id: "copy-uris", label: "Copy S3 URIs" },
      { id: "calculate-size", label: "Calculate Folder Size", prefix: "logs/" },
    ];

    for (const item of items) {
      selectionContextMenuAction(item, handlers)();
    }

    expect(handlers.onOpenNewTab).toHaveBeenCalledWith("logs/");
    expect(handlers.onDownload).toHaveBeenCalledOnce();
    expect(handlers.onDownloadOptions).toHaveBeenCalledOnce();
    expect(handlers.onRename).toHaveBeenCalledOnce();
    expect(handlers.onCopyRemote).toHaveBeenCalledOnce();
    expect(handlers.onDelete).toHaveBeenCalledOnce();
    expect(handlers.onCopyKeys).toHaveBeenCalledOnce();
    expect(handlers.onCopyUris).toHaveBeenCalledOnce();
    expect(handlers.onCalculateSize).toHaveBeenCalledWith("logs/");
  });

  it("maps object-only items to keyed handlers", () => {
    const handlers = createHandlers();
    const items: SelectionContextMenuItem[] = [
      { id: "preview", label: "Preview", objectKey: "logs/app.json" },
      { id: "tags", label: "Edit Tags", objectKey: "logs/app.json" },
      { id: "metadata", label: "Edit Metadata", objectKey: "logs/app.json" },
      { id: "presign", label: "Create Presigned URL", objectKey: "logs/app.json" },
    ];

    for (const item of items) {
      selectionContextMenuAction(item, handlers)();
    }

    expect(handlers.onPreview).toHaveBeenCalledWith("logs/app.json");
    expect(handlers.onTags).toHaveBeenCalledWith("logs/app.json");
    expect(handlers.onMetadata).toHaveBeenCalledWith("logs/app.json");
    expect(handlers.onPresign).toHaveBeenCalledWith("logs/app.json");
  });
});

function createHandlers(): SelectionContextMenuActionHandlers {
  return {
    onCalculateSize: vi.fn<(prefix: string) => void>(),
    onCopyKeys: vi.fn<() => void>(),
    onCopyRemote: vi.fn<() => void>(),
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
