import { Ellipsis, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../../shared/types.js";
import { refreshBuckets } from "../../../app/bucketList.js";
import { Badge } from "../../../components/ui/badge.js";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu.js";
import { SidebarGroupAction, SidebarGroupLabel } from "../../../components/ui/sidebar.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { closeOverlayNavigation } from "../../../state/overlayNavigationStore.js";
import { openManualBucketDialog } from "../manual/manualBucket.js";

interface SidebarBucketSectionHeaderProps {
	activeConnection?: ConnectionMetadata;
	announceCount: boolean;
	countLabel?: string;
	refreshing: boolean;
}

export function SidebarBucketSectionHeader({
	activeConnection,
	announceCount,
	countLabel,
	refreshing,
}: SidebarBucketSectionHeaderProps): ReactElement {
	return (
		<>
			<SidebarGroupLabel className="gap-2">
				<span>Buckets</span>
				{countLabel !== undefined && (
					<Badge
						key={announceCount ? "settled" : "pending"}
						aria-label={`Bucket count: ${countLabel}`}
						role={announceCount ? "status" : undefined}
						variant="secondary"
					>
						{countLabel}
					</Badge>
				)}
			</SidebarGroupLabel>
			{activeConnection && (
				<DropdownMenu>
					<DropdownMenuTrigger
						render={
							<SidebarGroupAction
								aria-label="Bucket actions"
								className="top-2.5 right-2.5 size-7"
								data-bucket-actions-trigger
								data-manual-bucket-dialog-opener
								type="button"
							/>
						}
					>
						<Ellipsis />
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-44">
						<DropdownMenuGroup>
							<DropdownMenuLabel>Bucket actions</DropdownMenuLabel>
							<DropdownMenuItem disabled={refreshing} onClick={() => void refreshBuckets(activeConnection)}>
								{refreshing ? <Spinner aria-hidden="true" /> : <RefreshCw />}
								Refresh buckets
							</DropdownMenuItem>
							<DropdownMenuItem
								onClick={() => {
									closeOverlayNavigation();
									openManualBucketDialog("sidebar");
								}}
							>
								<Plus />
								Add manual bucket
							</DropdownMenuItem>
						</DropdownMenuGroup>
					</DropdownMenuContent>
				</DropdownMenu>
			)}
		</>
	);
}
