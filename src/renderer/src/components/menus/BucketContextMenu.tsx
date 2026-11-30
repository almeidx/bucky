import { Fragment, type ReactElement } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import { type BucketContextMenuState, closeBucketContextMenu } from "../../state/contextMenuStore.js";
import { ContextMenuGroup, ContextMenuItem, ContextMenuSeparator } from "../ui/context-menu.js";
import { BucketContextMenuItemIcon } from "./BucketContextMenuItemIcon.js";
import {
	bucketContextMenuAction,
	type BucketMenuOpeners,
	buildBucketContextMenuModel,
} from "./bucketContextMenuModel.js";
import { ContextMenuFrame } from "./ContextMenuFrame.js";

interface BucketContextMenuItemsProps extends BucketMenuOpeners {
	/** The bucket the items are listed for. */
	bucket: BucketSummary;
	dismissBeforeAction?: () => void;
	/** The open menu the items act on; without one they do nothing. */
	menu: BucketContextMenuState | undefined;
	runAfterDismissal?: (action: () => void) => void;
}

export function BucketContextMenuItems({
	bucket,
	dismissBeforeAction,
	menu,
	openInCurrentTab,
	openInNewTab,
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
								variant={item.id === "delete-provider" ? "destructive" : "default"}
								onClick={() => {
									const action = bucketContextMenuAction(item, menu, { openInCurrentTab, openInNewTab });
									if ((item.id === "delete-provider" || item.id === "remove-pinned") && runAfterDismissal) {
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
export function BucketContextMenu({
	bucketContextMenu,
	openInNewTab,
}: {
	bucketContextMenu: BucketContextMenuState;
	openInNewTab: BucketMenuOpeners["openInNewTab"];
}): ReactElement {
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
				openInNewTab={openInNewTab}
			/>
		</ContextMenuFrame>
	);
}
