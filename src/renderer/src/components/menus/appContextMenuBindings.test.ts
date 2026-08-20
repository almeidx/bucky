import { describe, expect, it, vi } from "vitest";
import type { BucketSummary, ObjectRow } from "../../../../shared/types.js";
import type { CopyContextSource, DialogSource } from "../../state/dialogSources.js";
import type { BucketContextMenuState, ContextMenuState } from "../../state/contextMenuStore.js";
import {
  bindBucketContextMenuActions,
  bindSelectionContextMenuActions,
  type AppContextMenuBindings,
} from "./appContextMenuBindings.js";
import { bucketMenu, objectMenu } from "./contextMenuTestFixtures.js";

describe("appContextMenuBindings", () => {
  it("binds selection menu actions through the guarded object menu runner", () => {
    const bindings = createBindings();
    const menu = objectMenu();
    const handlers = bindSelectionContextMenuActions(bindings, menu);

    handlers.onDownload();
    runSelectionAction(bindings, menu);
    expect(bindings.requestDownload).toHaveBeenLastCalledWith(false, menu.rows, menu.source);

    handlers.onDownloadOptions();
    runSelectionAction(bindings, menu);
    expect(bindings.requestDownload).toHaveBeenLastCalledWith(true, menu.rows, menu.source);

    handlers.onRename();
    runSelectionAction(bindings, menu);
    expect(bindings.openRenameDialog).toHaveBeenLastCalledWith(menu.rows, menu.source);

    handlers.onCopyRemote();
    runSelectionAction(bindings, menu);
    expect(bindings.openCopyDialog).toHaveBeenLastCalledWith(menu.rows, menu.source);

    handlers.onDelete();
    runSelectionAction(bindings, menu);
    expect(bindings.requestDelete).toHaveBeenLastCalledWith(menu.rows, menu.source);

    handlers.onCopyKeys();
    runSelectionAction(bindings, menu);
    expect(bindings.copySelection).toHaveBeenLastCalledWith("key", menu.rows, menu.source);

    handlers.onCopyUris();
    runSelectionAction(bindings, menu);
    expect(bindings.copySelection).toHaveBeenLastCalledWith("uri", menu.rows, menu.source);

    const firstPrefixRow: ObjectRow = {
      id: "prefix:logs/",
      type: "prefix",
      key: "logs/",
      displayName: "logs",
    };
    const secondPrefixRow: ObjectRow = {
      id: "prefix:archives/",
      type: "prefix",
      key: "archives/",
      displayName: "archives",
    };
    // The rows come from the menu the handlers were bound to, so this half of
    // the case rebinds rather than replaying against a menu the handlers never
    // saw.
    const prefixMenu = { ...menu, rows: [firstPrefixRow, menu.rows[0]!, secondPrefixRow] };
    const prefixHandlers = bindSelectionContextMenuActions(bindings, prefixMenu);

    prefixHandlers.onCalculateSize();
    runSelectionAction(bindings, prefixMenu);
    expect(bindings.calculateFolderSize).toHaveBeenCalledTimes(2);
    expect(bindings.calculateFolderSize).toHaveBeenNthCalledWith(1, firstPrefixRow);
    expect(bindings.calculateFolderSize).toHaveBeenNthCalledWith(2, secondPrefixRow);

    prefixHandlers.onOpenNewTab("logs/");
    runSelectionAction(bindings, prefixMenu);
    expect(bindings.openFolderInNewTab).toHaveBeenLastCalledWith(firstPrefixRow);
  });

  it("binds single-object menu actions to the clicked key", () => {
    const bindings = createBindings();
    const menu = objectMenu();
    const handlers = bindSelectionContextMenuActions(bindings, menu);

    handlers.onPreview("logs/app.json");
    runSelectionAction(bindings, menu);
    expect(bindings.previewObject).toHaveBeenLastCalledWith("logs/app.json");

    handlers.onTags("logs/app.json");
    runSelectionAction(bindings, menu);
    expect(bindings.openTagsDialog).toHaveBeenLastCalledWith("logs/app.json");

    handlers.onMetadata("logs/app.json");
    runSelectionAction(bindings, menu);
    expect(bindings.openMetadataDialog).toHaveBeenLastCalledWith("logs/app.json");

    handlers.onPresign("logs/app.json");
    runSelectionAction(bindings, menu);
    expect(bindings.openPresignDialog).toHaveBeenLastCalledWith("logs/app.json");
  });

  it("binds bucket menu actions through the guarded bucket menu runner", () => {
    const bindings = createBindings();
    const menu = bucketMenu();
    const handlers = bindBucketContextMenuActions(bindings, menu);

    handlers.onOpen();
    runBucketAction(bindings, menu);
    expect(bindings.chooseBucket).toHaveBeenLastCalledWith(menu.bucket.name);

    handlers.onOpenNewTab();
    runBucketAction(bindings, menu);
    expect(bindings.openBucketInNewTab).toHaveBeenLastCalledWith(menu.bucket.name);

    handlers.onCopyName();
    runBucketAction(bindings, menu);
    expect(bindings.copyText).toHaveBeenLastCalledWith(
      "Copy bucket name",
      menu.bucket.name,
      menu.source,
    );

    handlers.onDelete();
    runBucketAction(bindings, menu);
    expect(bindings.requestDeleteBucket).toHaveBeenLastCalledWith(menu.bucket, menu.source);
  });
});

function createBindings(): AppContextMenuBindings {
  return {
    calculateFolderSize: vi.fn<() => void>(),
    chooseBucket: vi.fn<(bucketName: string) => void>(),
    copySelection:
      vi.fn<(format: "key" | "uri", rows?: ObjectRow[], source?: DialogSource) => void>(),
    copyText: vi.fn<(label: string, value: string, source?: CopyContextSource) => void>(),
    openBucketInNewTab: vi.fn<(bucketName: string) => void>(),
    openCopyDialog: vi.fn<(rows: ObjectRow[], source: DialogSource) => void>(),
    openCreateObjectDialog: vi.fn<AppContextMenuBindings["openCreateObjectDialog"]>(),
    openFolderInNewTab: vi.fn<(row: ObjectRow) => void>(),
    openMetadataDialog: vi.fn<(key: string) => void>(),
    openPresignDialog: vi.fn<(key: string) => void>(),
    openRenameDialog: vi.fn<(rows?: ObjectRow[], source?: DialogSource) => void>(),
    openTagsDialog: vi.fn<(key: string) => void>(),
    previewObject: vi.fn<(key: string) => void>(),
    requestDelete: vi.fn<(rows?: ObjectRow[], source?: DialogSource) => void>(),
    requestDeleteBucket:
      vi.fn<(bucket: BucketSummary, source: BucketContextMenuState["source"]) => void>(),
    requestDownload:
      vi.fn<(showOptions?: boolean, rows?: ObjectRow[], source?: DialogSource) => void>(),
    runBucketContextMenuAction:
      vi.fn<
        (
          menu: BucketContextMenuState | undefined,
          action: (menu: BucketContextMenuState) => void,
        ) => void
      >(),
    runContextMenuAction:
      vi.fn<
        (menu: ContextMenuState | undefined, action: (menu: ContextMenuState) => void) => void
      >(),
  };
}

// Every handler hands the runner the menu the binding was built for, so these
// assert that pairing before replaying the action the runner would have run.
function runSelectionAction(bindings: AppContextMenuBindings, menu: ContextMenuState): void {
  const [bound, action] = vi.mocked(bindings.runContextMenuAction).mock.lastCall ?? [];
  expect(bound).toBe(menu);
  expect(action).toBeDefined();
  action?.(menu);
}

function runBucketAction(bindings: AppContextMenuBindings, menu: BucketContextMenuState): void {
  const [bound, action] = vi.mocked(bindings.runBucketContextMenuAction).mock.lastCall ?? [];
  expect(bound).toBe(menu);
  expect(action).toBeDefined();
  action?.(menu);
}
