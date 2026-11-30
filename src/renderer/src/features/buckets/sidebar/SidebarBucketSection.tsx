import { AlertTriangle } from "lucide-react";
import { type ReactElement, useLayoutEffect, useRef } from "react";
import { formatCount } from "../../../../../shared/modelFormatting.js";
import type { BrowseTabState, BucketSummary, ConnectionMetadata } from "../../../../../shared/types.js";
import { Alert, AlertDescription } from "../../../components/ui/alert.js";
import { SidebarGroup, SidebarGroupContent } from "../../../components/ui/sidebar.js";
import type { BucketListNotice } from "../../../state/bucketListStore.js";
import { SidebarBucketEmptyState } from "./SidebarBucketEmptyState.js";
import { focusBucketListFallback } from "./sidebarBucketFocus.js";
import { SidebarBucketList } from "./SidebarBucketList.js";
import { SidebarBucketNotice } from "./SidebarBucketNotice.js";
import { buildSidebarBucketNoticeModel, type SidebarBucketNoticeModel } from "./sidebarBucketNoticeModel.js";
import { buildSidebarBucketRowModel, type SidebarBucketRowModel } from "./sidebarBucketRowModel.js";
import { SidebarBucketSectionHeader } from "./SidebarBucketSectionHeader.js";

interface SidebarBucketSectionProps {
	activeConnection?: ConnectionMetadata;
	activeTab?: BrowseTabState;
	announceStatus?: boolean;
	buckets: BucketSummary[];
	bucketListNotice?: BucketListNotice;
	bucketSelectionStatus?: string;
	openingBucket?: string;
}

export function SidebarBucketSection({
	activeConnection,
	activeTab,
	announceStatus = false,
	buckets,
	bucketListNotice,
	bucketSelectionStatus,
	openingBucket,
}: SidebarBucketSectionProps): ReactElement {
	const focusedBucketRef = useRef<string | undefined>(undefined);
	const model = buildSidebarBucketSectionModel({
		activeBucket: activeTab?.bucket,
		buckets,
		bucketListNotice,
		canRetryNotice: Boolean(activeConnection),
		openingBucket,
	});

	useLayoutEffect(() => {
		const focusedBucket = focusedBucketRef.current;
		if (!focusedBucket || model.rows.some((bucket) => bucket.name === focusedBucket)) {
			return;
		}
		focusedBucketRef.current = undefined;
		const activeElement = document.activeElement;
		if (!activeElement || activeElement === document.body || !activeElement.isConnected) {
			focusBucketListFallback();
		}
	}, [model.rows]);

	return (
		<SidebarGroup>
			<SidebarBucketSectionHeader
				activeConnection={activeConnection}
				announceCount={model.announceCount}
				countLabel={model.countLabel}
				refreshing={model.refreshing}
			/>
			<SidebarGroupContent className="flex flex-col gap-2">
				<SidebarBucketNotice activeConnection={activeConnection} notice={model.notice} />
				{bucketSelectionStatus && (
					<output aria-label="Bucket selection status" aria-live="polite">
						<Alert role="presentation" variant="destructive">
							<AlertTriangle aria-hidden="true" />
							<AlertDescription>{bucketSelectionStatus}</AlertDescription>
						</Alert>
					</output>
				)}
				{model.showEmpty && activeConnection ? (
					<SidebarBucketEmptyState activeConnection={activeConnection} />
				) : (
					<SidebarBucketList
						announceStatus={announceStatus}
						buckets={buckets}
						loading={model.notice?.kind === "loading"}
						onBucketFocus={(name) => {
							focusedBucketRef.current = name;
						}}
						rows={model.rows}
					/>
				)}
			</SidebarGroupContent>
		</SidebarGroup>
	);
}

interface SidebarBucketSectionModel {
	announceCount: boolean;
	countLabel?: string;
	notice?: SidebarBucketNoticeModel;
	refreshing: boolean;
	rows: SidebarBucketRowModel[];
	showEmpty: boolean;
}

interface SidebarBucketSectionModelOptions {
	activeBucket?: BrowseTabState["bucket"];
	buckets: readonly BucketSummary[];
	bucketListNotice?: BucketListNotice;
	canRetryNotice: boolean;
	openingBucket?: string;
}

export function buildSidebarBucketSectionModel({
	activeBucket,
	buckets,
	bucketListNotice,
	canRetryNotice,
	openingBucket,
}: SidebarBucketSectionModelOptions): SidebarBucketSectionModel {
	const initialLoading = bucketListNotice?.kind === "loading" && !bucketListNotice.refreshing;
	const notice = buildSidebarBucketNoticeModel(bucketListNotice, canRetryNotice);
	return {
		announceCount: bucketListNotice === undefined,
		countLabel: initialLoading ? undefined : formatCount(buckets.length),
		notice:
			notice?.refreshing && buckets.length > 0
				? { ...notice, message: "Refreshing buckets; current results remain available." }
				: notice,
		refreshing: bucketListNotice?.kind === "loading" && bucketListNotice.refreshing === true,
		rows: buckets.map((bucket) => buildSidebarBucketRowModel(bucket, activeBucket, openingBucket)),
		showEmpty: canRetryNotice && bucketListNotice === undefined && buckets.length === 0,
	};
}
