/* @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BucketSummary, ConnectionId } from "../../../../../shared/types.js";
import { bucketMenu, openMenuWorkspace } from "../../../state/contextMenuTestFixtures.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { getObjectPage } from "../../../state/objectPageStore.js";
import { overlayNavigationStore, setOverlayNavigationOpen } from "../../../state/overlayNavigationStore.js";
import { STALE_BUCKET_CONTEXT_MENU_STATUS } from "../../context-menu/contextMenuActionRunner.js";
import {
	bucketContextMenuAction,
	type BucketContextMenuItem,
	buildBucketContextMenuModel,
	runBucketMenuItem,
} from "./bucketContextMenuModel.js";

describe("bucketContextMenuModel", () => {
	it("builds bucket action items in stable order", () => {
		expect(buildBucketContextMenuModel(bucket())).toEqual({
			groups: [
				{
					id: "navigation",
					items: [
						{ id: "open", label: "Open Bucket" },
						{ id: "open-new-tab", label: "Open in New Tab" },
					],
				},
				{
					id: "clipboard",
					items: [{ id: "copy-name", label: "Copy Bucket Name" }],
				},
				{
					id: "removal",
					items: [{ id: "delete-provider", label: "Delete Bucket" }],
				},
			],
		});
	});

	it("presents local pin removal separately from remote delete", () => {
		expect(
			buildBucketContextMenuModel(bucket({ manuallyPinned: true, name: "manual-archive", status: "unverified" }))
				.groups.at(-1)
				?.items.at(-1),
		).toEqual({ id: "remove-pinned", label: "Remove Pinned Bucket" });
		expect(
			buildBucketContextMenuModel(bucket({ manuallyPinned: true, name: "verified-manual", status: "verified" }))
				.groups.at(-1)
				?.items.at(-1),
		).toEqual({ id: "delete-provider", label: "Delete Bucket" });
	});
});

describe("bucket menu item actions", () => {
	const open: BucketContextMenuItem = { id: "open", label: "Open Bucket" };
	const openNewTab: BucketContextMenuItem = { id: "open-new-tab", label: "Open in New Tab" };
	const copyName: BucketContextMenuItem = { id: "copy-name", label: "Copy Bucket Name" };
	const deleteProvider: BucketContextMenuItem = { id: "delete-provider", label: "Delete Bucket" };
	const menu = { ...bucketMenu(), bucket: bucket({ name: "archive" }) };
	let api: BuckyApi;
	let clipboardWrite: Mock<(text: string) => Promise<void>>;

	beforeEach(() => {
		clipboardWrite = vi.fn<(text: string) => Promise<void>>(async () => undefined);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
		api = openMenuWorkspace();
	});

	it("opens the menu's bucket in the current tab", async () => {
		bucketContextMenuAction(open, menu)();

		await vi.waitFor(() =>
			expect(api.updateTab).toHaveBeenCalledWith(
				expect.objectContaining({ id: menu.source.tabId, bucket: "archive", prefix: "" }),
			),
		);
	});

	it("opens in the current tab the way its surface asks to", () => {
		const openInCurrentTab = vi.fn<() => void>();

		bucketContextMenuAction(open, menu, openInCurrentTab)();

		expect(openInCurrentTab).toHaveBeenCalledOnce();
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("opens the menu's bucket in a new tab and dismisses overlay navigation", async () => {
		setOverlayNavigationOpen(true);

		bucketContextMenuAction(openNewTab, menu)();

		expect(overlayNavigationStore.state.open).toBe(false);
		await vi.waitFor(() =>
			expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "archive", prefix: "" })),
		);
		expect(vi.mocked(api.updateTab).mock.calls[0]?.[0].id).not.toBe(menu.source.tabId);
	});

	it("copies the menu's bucket name", async () => {
		bucketContextMenuAction(copyName, menu)();

		await vi.waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith("archive"));
	});

	it.each<BucketContextMenuItem>([deleteProvider, { id: "remove-pinned", label: "Remove Pinned Bucket" }])(
		"asks to confirm $id for the menu's bucket and source",
		(item) => {
			bucketContextMenuAction(item, menu)();

			expect(getDialogState()).toMatchObject({
				kind: "confirm-delete-bucket",
				bucket: menu.bucket,
				source: menu.source,
			});
		},
	);

	it("reports a menu whose tab has moved to another connection instead of acting", () => {
		openMenuWorkspace({ connectionId: "connection-2" as ConnectionId });

		bucketContextMenuAction(deleteProvider, menu)();

		expect(getDialogState().kind).toBe("none");
		expect(getObjectPage().status).toBe(STALE_BUCKET_CONTEXT_MENU_STATUS);
	});

	it("does nothing without an open menu", () => {
		bucketContextMenuAction(deleteProvider, undefined)();

		expect(getDialogState().kind).toBe("none");
	});

	it("runs an item outside a context menu without the stale-menu check", () => {
		runBucketMenuItem(deleteProvider, menu);

		expect(getDialogState()).toMatchObject({ kind: "confirm-delete-bucket", bucket: menu.bucket });
	});
});

function bucket(patch: Partial<BucketSummary> = {}): BucketSummary {
	return {
		manuallyPinned: false,
		name: "example-backups",
		status: "verified",
		...patch,
	};
}
