import { afterEach, describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../shared/types.js";
import {
  closeBucketContextMenu,
  closeBucketContextMenuForTrigger,
  closeContextMenu,
  closeContextMenus,
  contextMenuStore,
  showBucketContextMenu,
  showContextMenu,
  type BucketContextMenuState,
  type ContextMenuState,
} from "./contextMenuStore.js";
import type { ConnectionDialogSource, DialogSource } from "./dialogSources.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as BrowseTabState["id"] & TabId;
const objectSource: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "logs/",
};
const bucketSource: ConnectionDialogSource = { tabId, connectionId };

describe("contextMenuStore", () => {
  afterEach(() => {
    closeContextMenus();
  });

  it("shows object and bucket context menus as mutually exclusive state", () => {
    const object = objectMenu();
    const bucket = bucketMenu();

    showContextMenu(object);

    expect(contextMenuStore.state).toEqual({
      contextMenu: object,
      bucketContextMenu: undefined,
    });

    showBucketContextMenu(bucket);

    expect(contextMenuStore.state).toEqual({
      contextMenu: undefined,
      bucketContextMenu: bucket,
    });
  });

  it("closes individual menus without resetting the other side", () => {
    const object = objectMenu();
    const bucket = bucketMenu();

    showContextMenu(object);
    closeBucketContextMenu();

    expect(contextMenuStore.state).toEqual({
      contextMenu: object,
      bucketContextMenu: undefined,
    });

    showBucketContextMenu(bucket);
    closeContextMenu();

    expect(contextMenuStore.state).toEqual({
      contextMenu: undefined,
      bucketContextMenu: bucket,
    });
  });

  it("resets all context menu state", () => {
    showContextMenu(objectMenu());

    closeContextMenus();

    expect(contextMenuStore.state).toEqual({});
  });

  it("closes a bucket menu only for its exact trigger owner", () => {
    const menu = { ...bucketMenu(), triggerId: "example-backups" };
    showBucketContextMenu(menu);

    closeBucketContextMenuForTrigger("logs", menu.source);
    closeBucketContextMenuForTrigger(menu.triggerId, {
      ...menu.source,
      tabId: "tab-other" as BrowseTabState["id"],
    });

    expect(contextMenuStore.state.bucketContextMenu).toBe(menu);

    closeBucketContextMenuForTrigger(menu.triggerId, menu.source);

    expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
  });
});

function objectMenu(): ContextMenuState {
  return {
    x: 120,
    y: 240,
    source: objectSource,
    rows: [objectRow()],
  };
}

function bucketMenu(): BucketContextMenuState {
  return {
    x: 140,
    y: 260,
    bucket: bucket(),
    source: bucketSource,
  };
}

function objectRow(): ObjectRow {
  return {
    id: "object:logs/app.json",
    type: "object",
    key: "logs/app.json",
    displayName: "app.json",
    size: 100,
    lastModified: "2026-06-22T00:00:00.000Z",
    etag: '"app"',
    storageClass: "STANDARD",
  };
}

function bucket(): BucketSummary {
  return {
    name: "example-backups",
    status: "verified",
    manuallyPinned: false,
  };
}
