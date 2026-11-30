import type { BucketSummary } from "../../../../../shared/types.js";
import { copyText } from "../../../app/clipboard.js";
import type { BucketContextMenuState } from "../../../state/contextMenuStore.js";
import type { ConnectionDialogSource } from "../../../state/dialogSources.js";
import { runBucketContextMenuAction } from "../../context-menu/contextMenuActionRunner.js";
import { chooseBucket, openBucketInNewTab } from "../../sidebar/sidebarNavigation.js";
import { isLocalPinnedBucketRemoval, requestDeleteBucket } from "../delete/bucketDelete.js";

export type BucketContextMenuItem =
	| { id: "open"; label: "Open Bucket" }
	| { id: "open-new-tab"; label: "Open in New Tab" }
	| { id: "copy-name"; label: "Copy Bucket Name" }
	| { id: "delete-provider"; label: "Delete Bucket" }
	| { id: "remove-pinned"; label: "Remove Pinned Bucket" };

interface BucketContextMenuGroup {
	id: "navigation" | "clipboard" | "removal";
	items: readonly BucketContextMenuItem[];
}

interface BucketContextMenuModel {
	groups: readonly BucketContextMenuGroup[];
}

export function buildBucketContextMenuModel(bucket: BucketSummary): BucketContextMenuModel {
	const localPinnedRemoval = isLocalPinnedBucketRemoval(bucket);
	return {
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
				items: [
					localPinnedRemoval
						? { id: "remove-pinned", label: "Remove Pinned Bucket" }
						: { id: "delete-provider", label: "Delete Bucket" },
				],
			},
		],
	};
}

export function isDestructiveBucketMenuItem(item: BucketContextMenuItem): boolean {
	return item.id === "delete-provider";
}

/** Both removals ask for confirmation, so the dialog must open after the menu has gone. */
export function bucketMenuItemOpensDialog(item: BucketContextMenuItem): boolean {
	return item.id === "delete-provider" || item.id === "remove-pinned";
}

export function runBucketMenuItem(
	item: BucketContextMenuItem,
	{ bucket, source }: { bucket: BucketSummary; source: ConnectionDialogSource },
	openInCurrentTab?: () => void,
): void {
	switch (item.id) {
		case "copy-name":
			void copyText("Copy bucket name", bucket.name, source);
			break;
		case "delete-provider":
		case "remove-pinned":
			requestDeleteBucket(bucket, source);
			break;
		case "open":
			if (openInCurrentTab) {
				openInCurrentTab();
			} else {
				void chooseBucket(bucket.name);
			}
			break;
		case "open-new-tab":
			void openBucketInNewTab(bucket.name);
			break;
	}
}

export function bucketContextMenuAction(
	item: BucketContextMenuItem,
	menu: BucketContextMenuState | undefined,
	openInCurrentTab?: () => void,
): () => void {
	return () => runBucketContextMenuAction(menu, (open) => runBucketMenuItem(item, open, openInCurrentTab));
}
