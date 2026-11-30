import type { BucketSummary, ConnectionId, ConnectionMetadata, NormalizedError } from "../../../../shared/types.js";
import { type BucketListNotice, setBucketListNotice, setBuckets } from "../../state/bucketListStore.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { connectionDialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { buckyApi } from "../buckyApi.js";
import {
	beginBucketListRequest,
	invalidateBucketListRequest,
	isCurrentBucketListRequest,
} from "../request-guards/requestGuards.js";
import { upsertVisibleBucket } from "../state/appCollectionState.js";
import { bucketDiscoveryErrorMessage, normalizedProviderError } from "../state/appErrorState.js";

export interface BucketListLoadOptions {
	/** A refresh: the buckets already listed stay when discovery fails. */
	preserveOnError?: boolean;
	/** The result is dropped once this tab and connection are no longer the active ones. */
	source?: ConnectionDialogSource;
}

export interface VisibleBucketListLoadOptions {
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

/** Rediscovers a connection's buckets, keeping the ones already listed when discovery fails. */
export async function refreshBuckets(connection: ConnectionMetadata): Promise<void> {
	await loadBuckets(connection.id, {
		preserveOnError: true,
		source: connectionDialogSourceFromTab(getRendererActiveTab()),
	});
}

/** Loads the bucket list and keeps `bucket` in it even when discovery omits it or fails. */
export async function loadBucketsWithVisibleBucket(
	connectionId: ConnectionId,
	bucket: string,
	status: BucketSummary["status"] = "verified",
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
			const visibleStatus = currentStatus === "verified" || currentStatus === "error" ? currentStatus : status;
			return upsertVisibleBucket(retained, bucket, visibleStatus);
		});
		setBucketListNotice(undefined);
	} catch (error) {
		if (!isCurrentBucketListLoad(requestId, source)) {
			return;
		}
		setBuckets((current) => upsertVisibleBucket(current, bucket, status));
		setBucketListNotice(showErrorNotice ? bucketDiscoveryFailedNotice(error) : undefined);
	}
}

/** Makes any bucket list load in flight stale and drops its loading or error notice. */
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
		message: bucketDiscoveryErrorMessage(error),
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
