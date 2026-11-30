import { Ellipsis } from "lucide-react";
import { Fragment, type ReactElement } from "react";
import type { BucketSummary } from "../../../../../shared/types.js";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu.js";
import { SidebarMenuAction } from "../../../components/ui/sidebar.js";
import { useRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { useInAppContextMenuLayer } from "../../context-menu/contextMenuLayerContext.js";
import { BucketContextMenuItemIcon } from "./BucketContextMenuItemIcon.js";
import {
	buildBucketContextMenuModel,
	isDestructiveBucketMenuItem,
	runBucketMenuItem,
} from "./bucketContextMenuModel.js";

export function BucketDropdownMenu({ bucket }: { bucket: BucketSummary }): ReactElement | null {
	const activeTab = useRendererActiveTab();
	const layer = useInAppContextMenuLayer();
	if (!activeTab?.connectionId || !layer) {
		return null;
	}
	const source = { connectionId: activeTab.connectionId, tabId: activeTab.id };
	const model = buildBucketContextMenuModel(bucket);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<SidebarMenuAction
						aria-label={`Actions for bucket ${bucket.name}`}
						className="right-7"
						data-bucket-action-name={bucket.name}
						type="button"
					/>
				}
			>
				<Ellipsis />
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-44">
				{model.groups.map((group, index) => (
					<Fragment key={group.id}>
						{index > 0 && <DropdownMenuSeparator />}
						<DropdownMenuGroup>
							{index === 0 && <DropdownMenuLabel>Bucket actions</DropdownMenuLabel>}
							{group.items.map((item) => (
								<DropdownMenuItem
									key={item.id}
									className="whitespace-nowrap"
									variant={isDestructiveBucketMenuItem(item) ? "destructive" : "default"}
									onClick={() => runBucketMenuItem(item, { bucket, source })}
								>
									<BucketContextMenuItemIcon item={item} />
									{item.label}
								</DropdownMenuItem>
							))}
						</DropdownMenuGroup>
					</Fragment>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
