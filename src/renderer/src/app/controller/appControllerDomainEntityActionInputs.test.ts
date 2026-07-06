import { describe, expect, it } from "vitest";
import { closeContextMenu, closeContextMenus } from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import {
  buildDomainConnectionActionsOptions,
  buildDomainObjectActionsOptions,
} from "./appControllerDomainEntityActionInputs.js";
import { buildDomainConnectionActionsOptions as buildDomainConnectionActionsOptionsSource } from "./appControllerDomainConnectionActionInputs.js";
import { buildDomainObjectActionsOptions as buildDomainObjectActionsOptionsSource } from "./appControllerDomainObjectActionInputs.js";
import {
  clipboardActions,
  domainOptions,
  transferActions,
} from "./appControllerDomainActionInputsTestHelpers.js";

describe("app controller domain entity action input builders", () => {
  it("re-exports connection and object action input leaf builders", () => {
    expect(buildDomainConnectionActionsOptions).toBe(buildDomainConnectionActionsOptionsSource);
    expect(buildDomainObjectActionsOptions).toBe(buildDomainObjectActionsOptionsSource);
  });

  it("keeps connection inputs wired to chrome bucket actions rather than local bucket actions", () => {
    const options = domainOptions();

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
    const options = domainOptions();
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

  it("keeps boot-state optionals optional in entity projected inputs", () => {
    const options = domainOptions();

    expect(buildDomainConnectionActionsOptions(options)).not.toHaveProperty("activeTab");
    expect(buildDomainConnectionActionsOptions(options)).not.toHaveProperty("dialog");
    expect(
      buildDomainObjectActionsOptions(options, clipboardActions(), transferActions()),
    ).not.toHaveProperty("state");
  });
});
