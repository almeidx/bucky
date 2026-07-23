import { describe, expect, it } from "vitest";
import { closeBucketContextMenu, closeContextMenu } from "../../state/contextMenuStore.js";
import { buildShellContextMenuActions } from "./appControllerShellContextMenuActionSection.js";
import { createShellActionsInputHarness } from "./appControllerShellActionsTestHelpers.js";

describe("appControllerShellContextMenuActionSection", () => {
  it("maps context menu action props from their owning action groups", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellContextMenuActions(input);

    expect(actions.closeBucketContextMenu).toBe(closeBucketContextMenu);
    expect(actions.closeContextMenu).toBe(closeContextMenu);
    expect(actions.calculateFolderSize).toBe(refs.calculateFolderSize);
    expect(actions.copySelection).toBe(refs.copySelection);
    expect(actions.copyText).toBe(refs.copyText);
    expect(actions.openBucketInNewTab).toBe(refs.openBucketInNewTab);
    expect(actions.openFolderInNewTab).toBe(refs.openFolderInNewTab);
    expect(actions.openMetadataDialog).toBe(refs.openMetadataDialog);
    expect(actions.openPresignDialog).toBe(refs.openPresignDialog);
    expect(actions.openRenameDialog).toBe(refs.openRenameDialog);
    expect(actions.openTagsDialog).toBe(refs.openTagsDialog);
    expect(actions.previewObject).toBe(refs.previewObject);
    expect(actions.requestDelete).toBe(refs.requestDelete);
    expect(actions.requestDeleteBucket).toBe(refs.requestDeleteBucket);
    expect(actions.requestDownload).toBe(refs.requestDownload);
    expect(actions.runBucketContextMenuAction).toBe(refs.runBucketContextMenuAction);
    expect(actions.runContextMenuAction).toBe(refs.runContextMenuAction);
    expect(actions.chooseBucket).toBe(refs.chooseBucket);
  });
});
