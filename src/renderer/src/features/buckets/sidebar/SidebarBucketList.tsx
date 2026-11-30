import { CircleCheck, CircleHelp, CircleX, Folder } from "lucide-react";
import type { KeyboardEvent, ReactElement } from "react";
import type { BucketSummary } from "../../../../../shared/types.js";
import {
	SidebarMenu,
	SidebarMenuBadge,
	SidebarMenuButton,
	SidebarMenuItem,
	SidebarMenuSkeleton,
} from "../../../components/ui/sidebar.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { cn } from "../../../lib/utils.js";
import { closeOverlayNavigation } from "../../../state/overlayNavigationStore.js";
import { chooseBucket, openBucketContextMenu, openBucketFromAuxClick } from "../../sidebar/sidebarNavigation.js";
import { buildSidebarRowDescriptionModel } from "../../sidebar/sidebarRowDescriptionModel.js";
import { BucketContextMenuTrigger } from "../context-menu/BucketContextMenuTrigger.js";
import { BucketDropdownMenu } from "../context-menu/BucketDropdownMenu.js";
import type { SidebarBucketRowModel } from "./sidebarBucketRowModel.js";

interface SidebarBucketListProps {
	announceStatus?: boolean;
	buckets: BucketSummary[];
	loading: boolean;
	onBucketFocus: (name: string) => void;
	rows: SidebarBucketRowModel[];
}

export function SidebarBucketList({
	announceStatus = false,
	buckets,
	loading,
	onBucketFocus,
	rows,
}: SidebarBucketListProps): ReactElement {
	function openBucket(bucket: SidebarBucketRowModel): void {
		if (!bucket.opening) {
			void chooseBucket(bucket.name, { onAccepted: closeOverlayNavigation });
		}
	}

	const showSkeletons = loading && rows.length === 0;

	if (showSkeletons) {
		return (
			<SidebarMenu aria-hidden="true">
				{["first", "second", "third"].map((key) => (
					<SidebarMenuItem key={key}>
						<SidebarMenuSkeleton className="h-8" showIcon />
					</SidebarMenuItem>
				))}
			</SidebarMenu>
		);
	}

	return (
		<SidebarMenu aria-label="Buckets">
			{rows.map((bucket) => {
				const sourceBucket = buckets.find((item) => item.name === bucket.name);
				const description = buildSidebarRowDescriptionModel("bucket", bucket.name, [bucket.statusSummary]);
				const renderedStatus: RenderedBucketStatus = bucket.opening
					? "opening"
					: (sourceBucket?.status ?? "unverified");
				return sourceBucket ? (
					<SidebarMenuItem key={bucket.name}>
						<BucketContextMenuTrigger
							bucket={sourceBucket}
							onOpenCurrentTab={() => openBucket(bucket)}
							trigger={(menuOpen) => (
								<SidebarMenuButton
									aria-busy={bucket.opening || undefined}
									aria-current={bucket.active ? "page" : undefined}
									aria-describedby={description.ariaDescribedBy}
									aria-keyshortcuts="Shift+F10"
									aria-disabled={bucket.opening || undefined}
									aria-label={`Open bucket ${bucket.name}`}
									className="pr-14!"
									data-bucket-name={bucket.name}
									isActive={bucket.active || menuOpen}
									onAuxClick={(event) => openBucketFromAuxClick(bucket.name, event)}
									onClick={() => openBucket(bucket)}
									onContextMenu={(event) => openBucketContextMenu(sourceBucket, event)}
									onFocus={() => onBucketFocus(bucket.name)}
									onKeyDown={openSidebarBucketContextMenuFromKeyboard}
									size="default"
									title={[bucket.name, description.summary?.text].filter(Boolean).join(" · ")}
									type="button"
								>
									{bucket.opening ? <Spinner aria-hidden="true" data-icon="inline-start" /> : <Folder />}
									<span className="min-w-0 flex-1 truncate" data-bucket-label={bucket.name}>
										{bucket.name}
									</span>
									{description.summary && (
										<span className="sr-only" id={description.summary.id}>
											{description.summary.text}
										</span>
									)}
								</SidebarMenuButton>
							)}
						/>
						<BucketDropdownMenu bucket={sourceBucket} />
						<SidebarMenuBadge
							aria-live={announceStatus && bucket.opening ? "polite" : undefined}
							aria-label={`Bucket status: ${bucketStatusLabel(renderedStatus)}`}
							className={bucketStatusClassName(renderedStatus)}
							data-bucket-status={renderedStatus}
							id={description.statusId}
							role={announceStatus && bucket.opening ? "status" : "img"}
						>
							{bucketStatusIcon(renderedStatus)}
							<span className="sr-only">{bucketStatusLabel(renderedStatus)}</span>
						</SidebarMenuBadge>
					</SidebarMenuItem>
				) : undefined;
			})}
		</SidebarMenu>
	);
}

type RenderedBucketStatus = BucketSummary["status"] | "opening";

function bucketStatusLabel(status: RenderedBucketStatus): string {
	return status === "unverified" ? "not verified" : status;
}

function bucketStatusClassName(status: RenderedBucketStatus): string {
	return cn("size-5 px-0 [&>svg]:size-3.5", {
		"text-destructive": status === "error",
		"text-muted-foreground": status !== "error" && status !== "verified",
		"text-primary": status === "verified",
	});
}

function bucketStatusIcon(status: RenderedBucketStatus): ReactElement {
	if (status === "verified") {
		return <CircleCheck aria-hidden="true" data-bucket-status-icon="verified" />;
	}
	if (status === "error") {
		return <CircleX aria-hidden="true" data-bucket-status-icon="error" />;
	}
	if (status === "loading" || status === "opening") {
		return <Spinner aria-hidden="true" data-bucket-status-icon={status} />;
	}
	return <CircleHelp aria-hidden="true" data-bucket-status-icon="unverified" />;
}

export function openSidebarBucketContextMenuFromKeyboard(event: KeyboardEvent<HTMLButtonElement>): boolean {
	if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
		return false;
	}
	event.preventDefault();
	event.stopPropagation();
	const bounds = event.currentTarget.getBoundingClientRect();
	event.currentTarget.dispatchEvent(
		new MouseEvent("contextmenu", {
			bubbles: true,
			cancelable: true,
			clientX: Math.round(bounds.left + 24),
			clientY: Math.round(bounds.top + Math.min(bounds.height / 2, 24)),
		}),
	);
	return true;
}
