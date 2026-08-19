import { describe, expect, it } from "vitest";
import {
  closeBucketContextMenu,
  closeContextMenu,
  closeContextMenus,
} from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { buildDomainBucketActionsOptions } from "./appControllerDomainBucketActionInputs.js";
import { buildDomainClipboardActionsOptions } from "./appControllerDomainClipboardActionInputs.js";
import { buildDomainContextMenuActionsOptions } from "./appControllerDomainContextMenuActionInputs.js";
import { buildDomainTransferActionsOptions } from "./appControllerDomainTransferActionInputs.js";
import { buildDomainConnectionActionsOptions } from "./appControllerDomainConnectionActionInputs.js";
import { buildDomainObjectActionsOptions } from "./appControllerDomainObjectActionInputs.js";
import {
  clipboardActions,
  domainOptions,
  transferActions,
} from "./appControllerDomainActionInputsTestHelpers.js";

const options = domainOptions();

describe("app controller domain action input builders", () => {
  it("projects transfer, clipboard, context-menu, and bucket inputs from domain options", () => {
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
    expect(buildDomainTransferActionsOptions(options)).not.toHaveProperty("state");
    expect(buildDomainBucketActionsOptions(options)).not.toHaveProperty("dialog");
  });

  it("keeps connection inputs wired to chrome bucket actions rather than local bucket actions", () => {
    const input = buildDomainConnectionActionsOptions(options);

    expect(input).not.toHaveProperty("activeTab");
    expect(input.api).toBe(options.api);
    expect(input.bucketActions.invalidateBucketListRequest).toBe(
      options.chromeActions.bucketActions.invalidateBucketListRequest,
    );
    expect(input.bucketActions.loadBuckets).toBe(options.chromeActions.bucketActions.loadBuckets);
    expect(input.bucketActions.loadBucketsWithVisibleBucket).toBe(
      options.chromeActions.bucketActions.loadBucketsWithVisibleBucket,
    );
    expect(input.cleanupActions).toBe(options.browserRequests.cleanup);
    expect(input).not.toHaveProperty("dialog");
    expect(input.setters.setBucketListNotice).toBe(options.store.setBucketListNotice);
    expect(input.setters.setBuckets).toBe(options.store.setBuckets);
    expect(input.setters.setDialog).toBe(setDialog);
    expect(input.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.setters.setTestingConnectionId).toBe(options.store.setTestingConnectionId);
    expect(input.sidebarNavigationActions).toBe(options.browserActions.sidebarNavigationActions);
    expect(input.snapshotActions.applyConfigSnapshot).toBe(options.store.applyConfigSnapshot);
    expect(input.snapshotActions.applySnapshot).toBe(options.store.applySnapshot);
    expect(input.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input.snapshotActions.latestSnapshot).toBe(options.store.latestSnapshot);
    expect(input.viewActions.updateActiveTab).toBe(
      options.browserActions.viewStateActions.updateActiveTab,
    );
  });

  it("builds object inputs from existing clipboard, transfer, focus, and object-detail groups", () => {
    const clipboard = clipboardActions();
    const transfer = transferActions();

    const input = buildDomainObjectActionsOptions(options, clipboard, transfer);

    expect(input.api).toBe(options.api);
    expect(input.clipboardActions.copyBucketName).toBe(clipboard.copyBucketName);
    expect(input.clipboardActions.copyInspectorRawKey).toBe(clipboard.copyInspectorRawKey);
    expect(input.clipboardActions.copyInspectorS3Uri).toBe(clipboard.copyInspectorS3Uri);
    expect(input.clipboardActions.copySelection).toBe(clipboard.copySelection);
    expect(input.contextMenuActions.closeContextMenu).toBe(closeContextMenu);
    expect(input.contextMenuActions.closeContextMenus).toBe(closeContextMenus);
    expect(input.focusActions).toBe(options.browserRequests.focus);
    expect(input.objectDetailsActions).toBe(options.browserActions.objectDetailsActions);
    expect(input.requestDownload).toBe(transfer.requestDownload);
    expect(input.setters.setDialog).toBe(setDialog);
    expect(input.setters.setInspector).toBe(options.store.setInspector);
    expect(input.setters.setObjectPage).toBe(options.store.setObjectPage);
    expect(input.snapshotActions.applySnapshot).toBe(options.store.applySnapshot);
    expect(input.snapshotActions.latestActiveTab).toBe(options.store.latestActiveTab);
    expect(input.snapshotActions.latestSnapshot).toBe(options.store.latestSnapshot);
    expect(input).not.toHaveProperty("state");
  });
});
