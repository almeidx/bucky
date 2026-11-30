/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import type { TabId } from "../../../shared/types.js";
import { bucketMenu, objectMenu } from "../components/menus/contextMenuTestFixtures.js";
import {
	closeBucketContextMenu,
	closeBucketContextMenuForTrigger,
	closeContextMenu,
	closeContextMenus,
	contextMenuStore,
	showBucketContextMenu,
	showContextMenu,
} from "./contextMenuStore.js";

describe("contextMenuStore", () => {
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
			tabId: "tab-other" as TabId,
		});

		expect(contextMenuStore.state.bucketContextMenu).toBe(menu);

		closeBucketContextMenuForTrigger(menu.triggerId, menu.source);

		expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
	});
});
