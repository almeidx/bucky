import type { BucketSummary } from "../../../../shared/types.js";
import { requestDeleteBucket } from "../../app/buckets/bucketDelete.js";
import { copyText } from "../../commands/clipboard.js";
import type { BucketContextMenuState } from "../../state/contextMenuStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { chooseBucket } from "../chrome/sidebarNavigation.js";
import { isLocalPinnedBucketRemoval } from "../dialogs/dialogHelpers.js";
import { runBucketContextMenuAction } from "./contextMenuActionRunner.js";

export type BucketContextMenuItem =
	| { id: "open"; label: "Open Bucket" }
	| { id: "open-new-tab"; label: "Open in New Tab" }
	| { id: "copy-name"; label: "Copy Bucket Name" }
	| { id: "delete-provider"; label: "Delete Bucket" }
	| { id: "remove-pinned"; label: "Remove Pinned Bucket" };

export interface BucketContextMenuGroup {
	id: "navigation" | "clipboard" | "removal";
	items: readonly BucketContextMenuItem[];
}

export interface BucketContextMenuModel {
	bucketName: string;
	groups: readonly BucketContextMenuGroup[];
}

export function buildBucketContextMenuModel(bucket: BucketSummary): BucketContextMenuModel {
	const localPinnedRemoval = isLocalPinnedBucketRemoval(bucket);
	return {
		bucketName: bucket.name,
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

/** How the surface showing a bucket menu opens the bucket. */
export interface BucketMenuOpeners {
	/** Replaces opening the bucket in the current tab, for a surface that has its own way to. */
	openInCurrentTab?: () => void;
	openInNewTab: (bucketName: string) => void | Promise<void>;
}

/** Does what `item` stands for to `bucket`, as seen from the connection in `source`. */
export function runBucketMenuItem(
	item: BucketContextMenuItem,
	{ bucket, source }: { bucket: BucketSummary; source: ConnectionDialogSource },
	{ openInCurrentTab, openInNewTab }: BucketMenuOpeners,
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
			void openInNewTab(bucket.name);
			break;
	}
}

/**
 * What choosing `item` does in the context menu `menu`: the bucket and source
 * are the ones the menu captured when it opened, and a menu whose tab has since
 * moved to another connection reports that instead of acting.
 */
export function bucketContextMenuAction(
	item: BucketContextMenuItem,
	menu: BucketContextMenuState | undefined,
	openers: BucketMenuOpeners,
): () => void {
	return () => runBucketContextMenuAction(menu, (open) => runBucketMenuItem(item, open, openers));
}
