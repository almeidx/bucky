import { describe, expect, it } from "vitest";
import {
  closeBucketContextMenu,
  closeContextMenu,
  closeContextMenus,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import {
  buildDomainBucketActionsOptions,
  buildDomainClipboardActionsOptions,
  buildDomainContextMenuActionsOptions,
  buildDomainTransferActionsOptions,
} from "./appControllerDomainBaseActionInputs.js";
import { buildDomainBucketActionsOptions as buildDomainBucketActionsOptionsSource } from "./appControllerDomainBucketActionInputs.js";
import { buildDomainClipboardActionsOptions as buildDomainClipboardActionsOptionsSource } from "./appControllerDomainClipboardActionInputs.js";
import { buildDomainContextMenuActionsOptions as buildDomainContextMenuActionsOptionsSource } from "./appControllerDomainContextMenuActionInputs.js";
import { buildDomainTransferActionsOptions as buildDomainTransferActionsOptionsSource } from "./appControllerDomainTransferActionInputs.js";
import { domainOptions } from "./appControllerDomainActionInputsTestHelpers.js";

describe("app controller domain base action input builders", () => {
  it("re-exports base action input leaf builders", () => {
    expect(buildDomainBucketActionsOptions).toBe(buildDomainBucketActionsOptionsSource);
    expect(buildDomainClipboardActionsOptions).toBe(buildDomainClipboardActionsOptionsSource);
    expect(buildDomainContextMenuActionsOptions).toBe(buildDomainContextMenuActionsOptionsSource);
    expect(buildDomainTransferActionsOptions).toBe(buildDomainTransferActionsOptionsSource);
  });

  it("projects transfer, clipboard, context-menu, and bucket inputs from domain options", () => {
    const options = domainOptions();

    const transferInput = buildDomainTransferActionsOptions(options);
    const clipboardInput = buildDomainClipboardActionsOptions(options);
    const contextMenuInput = buildDomainContextMenuActionsOptions(options);
    const bucketInput = buildDomainBucketActionsOptions(options);

    expect(transferInput.api).toBe(options.api);
    expect(transferInput.setters.setDialog).toBe(setDialog);
    expect(transferInput.setters.setDraggingUpload).toBe(options.store.setDraggingUpload);
    expect(transferInput.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(transferInput.snapshotActions.applyDownloadPreferencesSnapshot).toBe(
      options.store.applyDownloadPreferencesSnapshot,
    );
    expect(transferInput.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(transferInput).not.toHaveProperty("state");
    expect(clipboardInput.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(clipboardInput.setObjectPage).toBe(options.store.setObjectPage);
    expect(contextMenuInput.closeBucketContextMenu).toBe(closeBucketContextMenu);
    expect(contextMenuInput.closeContextMenu).toBe(closeContextMenu);
    expect(contextMenuInput.closeContextMenus).toBe(closeContextMenus);
    expect(contextMenuInput.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(contextMenuInput.setObjectPage).toBe(options.store.setObjectPage);
    expect(bucketInput.api).toBe(options.api);
    expect(bucketInput.browserRequests).toBe(options.browserRequests);
    expect(bucketInput.contextMenuActions.closeContextMenus).toBe(closeContextMenus);
    expect(bucketInput).not.toHaveProperty("dialog");
    expect(bucketInput.setters.setBucketListNotice).toBe(options.store.setBucketListNotice);
    expect(bucketInput.setters.setBuckets).toBe(options.store.setBuckets);
    expect(bucketInput.setters.setDialog).toBe(setDialog);
    expect(bucketInput.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(bucketInput.setters.setPreview).toBe(options.store.setPreview);
    expect(bucketInput.snapshotActions.applyConfigSnapshot).toBe(options.store.applyConfigSnapshot);
    expect(bucketInput.snapshotActions.applySnapshot).toBe(options.store.applySnapshot);
    expect(bucketInput.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(bucketInput.snapshotActions.latestSnapshot).toBe(options.store.latestSnapshot);
  });

  it("keeps boot-state optionals optional in base projected inputs", () => {
    const options = domainOptions();

    expect(buildDomainTransferActionsOptions(options)).not.toHaveProperty("state");
    expect(buildDomainBucketActionsOptions(options)).not.toHaveProperty("dialog");
  });
});
