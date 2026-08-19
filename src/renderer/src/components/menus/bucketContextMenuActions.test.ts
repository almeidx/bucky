import { describe, expect, it, vi } from "vitest";
import {
  bucketContextMenuAction,
  type BucketContextMenuActionHandlers,
} from "./bucketContextMenuActions.js";
import type { BucketContextMenuItem } from "./bucketContextMenuModel.js";

describe("bucketContextMenuActions", () => {
  it("maps bucket items to their handlers", () => {
    const handlers = createHandlers();
    const items: BucketContextMenuItem[] = [
      { id: "open", label: "Open Bucket" },
      { id: "open-new-tab", label: "Open in New Tab" },
      { id: "copy-name", label: "Copy Bucket Name" },
      { id: "delete-provider", label: "Delete Bucket" },
      { id: "remove-pinned", label: "Remove Pinned Bucket" },
    ];

    for (const item of items) {
      bucketContextMenuAction(item, handlers)();
    }

    expect(handlers.onOpen).toHaveBeenCalledOnce();
    expect(handlers.onOpenNewTab).toHaveBeenCalledOnce();
    expect(handlers.onCopyName).toHaveBeenCalledOnce();
    expect(handlers.onDelete).toHaveBeenCalledTimes(2);
  });
});

function createHandlers(): BucketContextMenuActionHandlers {
  return {
    onCopyName: vi.fn<() => void>(),
    onDelete: vi.fn<() => void>(),
    onOpen: vi.fn<() => void>(),
    onOpenNewTab: vi.fn<() => void>(),
  };
}
