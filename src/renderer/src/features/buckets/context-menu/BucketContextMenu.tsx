import { Fragment, type ReactElement } from "react";
import type { BucketSummary } from "../../../../../shared/types.js";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator } from "../../../components/ui/context-menu.js";
import { type BucketContextMenuState, closeBucketContextMenu } from "../../../state/contextMenuStore.js";
import { ContextMenuFrame } from "../../context-menu/ContextMenuFrame.js";
import { BucketContextMenuItemIcon } from "./BucketContextMenuItemIcon.js";
import {
	bucketContextMenuAction,
	bucketMenuItemOpensDialog,
	buildBucketContextMenuModel,
	isDestructiveBucketMenuItem,
} from "./bucketContextMenuModel.js";

interface BucketContextMenuItemsProps {
	bucket: BucketSummary;
	dismissBeforeAction?: () => void;
	/** The open menu the items act on; without one they do nothing. */
	menu: BucketContextMenuState | undefined;
	/** Replaces opening the bucket in the current tab, for a surface that has its own way to. */
	openInCurrentTab?: () => void;
	runAfterDismissal?: (action: () => void) => void;
}

export function BucketContextMenuItems({
	bucket,
	dismissBeforeAction,
	menu,
	openInCurrentTab,
	runAfterDismissal,
}: BucketContextMenuItemsProps): ReactElement {
	const model = buildBucketContextMenuModel(bucket);
	const run = (action: () => void) => {
		dismissBeforeAction?.();
		action();
	};

	return (
		<>
			{model.groups.map((group, index) => (
				<Fragment key={group.id}>
					{index > 0 && <ContextMenuSeparator />}
					<ContextMenuGroup>
						{group.items.map((item) => (
							<ContextMenuItem
								key={item.id}
								className="whitespace-nowrap"
								{...(dismissBeforeAction ? { closeOnClick: false } : {})}
								variant={isDestructiveBucketMenuItem(item) ? "destructive" : "default"}
								onClick={() => {
									const action = bucketContextMenuAction(item, menu, openInCurrentTab);
									if (bucketMenuItemOpensDialog(item) && runAfterDismissal) {
										runAfterDismissal(action);
									} else {
										run(action);
									}
								}}
							>
								<BucketContextMenuItemIcon item={item} />
								{item.label}
							</ContextMenuItem>
						))}
					</ContextMenuGroup>
				</Fragment>
			))}
		</>
	);
}

/** The bucket menu opened at a position rather than from a trigger element. */
export function BucketContextMenu({ bucketContextMenu }: { bucketContextMenu: BucketContextMenuState }): ReactElement {
	return (
		<ContextMenuFrame
			ariaLabel={`Bucket actions for ${bucketContextMenu.bucket.name}`}
			position={bucketContextMenu}
			onClose={closeBucketContextMenu}
		>
			<BucketContextMenuItems
				bucket={bucketContextMenu.bucket}
				dismissBeforeAction={closeBucketContextMenu}
				menu={bucketContextMenu}
			/>
		</ContextMenuFrame>
	);
}
