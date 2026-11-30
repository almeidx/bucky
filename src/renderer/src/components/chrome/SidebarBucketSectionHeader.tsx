import { Ellipsis, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { refreshBuckets } from "../../app/buckets/bucketList.js";
import { openManualBucketDialog } from "../../app/buckets/manualBucket.js";
import { Badge } from "../ui/badge.js";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { SidebarGroupAction, SidebarGroupLabel } from "../ui/sidebar.js";
import { Spinner } from "../ui/spinner.js";

interface SidebarBucketSectionHeaderProps {
	activeConnection?: ConnectionMetadata;
	announceCount: boolean;
	/** Closes the navigation sheet the header is shown in, when it is shown in one. */
	closeOverlay?: () => void;
	countLabel?: string;
	refreshing: boolean;
}

export function SidebarBucketSectionHeader({
	activeConnection,
	announceCount,
	closeOverlay,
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
									closeOverlay?.();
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
