import type { BucketSummary, ConnectionId, ConnectionMetadata, NormalizedError } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import {
	beginBucketListRequest,
	invalidateBucketListRequest,
	isCurrentBucketListRequest,
} from "../../app/request-guards/requestGuards.js";
import { normalizedProviderError } from "../../app/state/appErrorState.js";
import { type BucketListNotice, setBucketListNotice, setBuckets } from "../../state/bucketListStore.js";
import {
	type ConnectionDialogSource,
	connectionDialogSourceFromTab,
	isActiveConnectionDialogSource,
} from "../../state/dialogSources.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";

interface BucketListLoadOptions {
	preserveOnError?: boolean;
	source?: ConnectionDialogSource;
}

interface VisibleBucketListLoadOptions {
	showErrorNotice?: boolean;
	source?: ConnectionDialogSource;
}

export async function loadBuckets(
	connectionId: ConnectionId,
	{ preserveOnError, source }: BucketListLoadOptions = {},
): Promise<void> {
	const requestId = beginBucketListLoad(preserveOnError);
	try {
		const discovered = await buckyApi().listBuckets(connectionId);
		if (!isCurrentBucketListLoad(requestId, source)) {
			return;
		}
		setBuckets((current) => retainDiscoveredBucketHealth(discovered, current));
		setBucketListNotice(undefined);
	} catch (error) {
		if (!isCurrentBucketListLoad(requestId, source)) {
			return;
		}
		if (!preserveOnError) {
			setBuckets([]);
		}
		setBucketListNotice(bucketDiscoveryFailedNotice(error, preserveOnError));
	}
}

export async function refreshBuckets(connection: ConnectionMetadata): Promise<void> {
	await loadBuckets(connection.id, {
		preserveOnError: true,
		source: connectionDialogSourceFromTab(getRendererActiveTab()),
	});
}

export async function loadBucketsWithVisibleBucket(
	connectionId: ConnectionId,
	bucket: string,
	{ showErrorNotice, source }: VisibleBucketListLoadOptions = {},
): Promise<void> {
	const requestId = beginBucketListLoad();
	try {
		const discovered = await buckyApi().listBuckets(connectionId);
		if (!isCurrentBucketListLoad(requestId, source)) {
			return;
		}
		setBuckets((current) => {
			const retained = retainDiscoveredBucketHealth(discovered, current);
			const currentStatus = current.find((candidate) => candidate.name === bucket)?.status;
			return withVisibleBucket(
				retained,
				bucket,
				currentStatus === "verified" || currentStatus === "error" ? currentStatus : "unverified",
			);
		});
		setBucketListNotice(undefined);
	} catch (error) {
		if (!isCurrentBucketListLoad(requestId, source)) {
			return;
		}
		setBuckets((current) => withVisibleBucket(current, bucket, "unverified"));
		setBucketListNotice(showErrorNotice ? bucketDiscoveryFailedNotice(error) : undefined);
	}
}

function withVisibleBucket(buckets: BucketSummary[], name: string, status: BucketSummary["status"]): BucketSummary[] {
	if (buckets.some((bucket) => bucket.name === name)) {
		return buckets;
	}
	return [...buckets, { name, status, manuallyPinned: true }];
}

export function invalidateBucketListLoad(): void {
	invalidateBucketListRequest();
	setBucketListNotice(undefined);
}

export function updateVisibleBucketStatus(
	bucketName: string,
	status: BucketSummary["status"],
	error?: NormalizedError,
): void {
	setBuckets((current) => {
		const health = { status, error: status === "error" ? error : undefined };
		const index = current.findIndex((bucket) => bucket.name === bucketName);
		if (index === -1) {
			return [...current, { name: bucketName, ...health, manuallyPinned: true }];
		}
		const next = [...current];
		next[index] = { ...current[index]!, ...health };
		return next;
	});
}

function beginBucketListLoad(refreshing = false): number {
	const requestId = beginBucketListRequest();
	setBucketListNotice(
		refreshing
			? { kind: "loading", message: "Refreshing buckets.", refreshing: true }
			: { kind: "loading", message: "Loading buckets." },
	);
	return requestId;
}

function isCurrentBucketListLoad(requestId: number, source: ConnectionDialogSource | undefined): boolean {
	if (!isCurrentBucketListRequest(requestId)) {
		return false;
	}
	if (source && !isActiveConnectionDialogSource(getRendererActiveTab(), source)) {
		setBucketListNotice(undefined);
		return false;
	}
	return true;
}

function bucketDiscoveryFailedNotice(error: unknown, refreshing?: boolean): BucketListNotice {
	const recovery = normalizedProviderError(error)?.hint;
	return {
		kind: "error",
		message:
			normalizedProviderError(error)?.message ?? (error instanceof Error ? error.message : "Bucket discovery failed."),
		...(recovery ? { recovery } : {}),
		title: refreshing ? "Bucket refresh failed" : "Bucket discovery failed",
	};
}

function retainDiscoveredBucketHealth(discovered: BucketSummary[], current: BucketSummary[]): BucketSummary[] {
	const currentByName = new Map(current.map((bucket) => [bucket.name, bucket]));
	let changed = false;
	const next = discovered.map((bucket) => {
		if (bucket.manuallyPinned || bucket.status !== "unverified") {
			return bucket;
		}
		const previous = currentByName.get(bucket.name);
		if (!previous || (previous.status !== "verified" && previous.status !== "error")) {
			return bucket;
		}
		changed = true;
		return {
			...bucket,
			...(previous.status === "error" && previous.error ? { error: previous.error } : {}),
			...(previous.region ? { region: previous.region } : {}),
			status: previous.status,
		};
	});
	return changed ? next : discovered;
}
