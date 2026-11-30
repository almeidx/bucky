/* @vitest-environment happy-dom */
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BucketSummary, NormalizedError, TabId } from "../../../../shared/types.js";
import { beginBucketListRequest, isCurrentBucketListRequest } from "../../app/request-guards/requestGuards.js";
import {
	type BucketListNotice,
	bucketListStore,
	setBucketListNotice,
	setBuckets,
} from "../../state/bucketListStore.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import {
	invalidateBucketListLoad,
	loadBuckets,
	loadBucketsWithVisibleBucket,
	updateVisibleBucketStatus,
} from "./bucketList.js";

type ListBuckets = BuckyApi["listBuckets"];

const source: ConnectionDialogSource = { tabId, connectionId };
const loadingNotice: BucketListNotice = { kind: "loading", message: "Loading buckets." };
const refreshingNotice: BucketListNotice = {
	kind: "loading",
	message: "Refreshing buckets.",
	refreshing: true,
};
const normalizedError: NormalizedError = {
	category: "access-denied",
	hint: "Manually pin buckets when ListBuckets is unavailable.",
	message: "Bucket discovery was denied.",
	title: "Access denied",
};

function bucket(name: string, overrides: Partial<BucketSummary> = {}): BucketSummary {
	return {
		name,
		status: "verified",
		manuallyPinned: false,
		...overrides,
	};
}

function failingListBuckets(error: unknown): ListBuckets {
	return vi.fn<ListBuckets>(() => Promise.reject(error));
}

/** Seeds the stores and the preload api, and records every notice the store goes through afterwards. */
function setup({
	activeTabId = tabId,
	buckets = [],
	listBuckets = vi.fn<ListBuckets>(async () => []),
	notice,
}: {
	activeTabId?: TabId;
	buckets?: BucketSummary[];
	listBuckets?: ListBuckets;
	notice?: BucketListNotice;
} = {}) {
	setRendererSnapshot(makeSnapshot(makeState({ id: activeTabId })));
	setBuckets(buckets);
	setBucketListNotice(notice);
	installMockApi(undefined, { listBuckets });

	const noticeUpdates: Array<BucketListNotice | undefined> = [];
	let latestNotice = notice;
	const subscription = bucketListStore.subscribe(() => {
		const next = bucketListStore.state.bucketListNotice;
		if (next !== latestNotice) {
			latestNotice = next;
			noticeUpdates.push(next);
		}
	});
	onTestFinished(() => subscription.unsubscribe());

	return { listBuckets, noticeUpdates };
}

function currentBuckets(): BucketSummary[] {
	return bucketListStore.state.buckets;
}

function currentNotice(): BucketListNotice | undefined {
	return bucketListStore.state.bucketListNotice;
}

describe("loading the bucket list", () => {
	it("loads buckets with loading and success notice transitions", async () => {
		const nextBuckets = [bucket("example-backups"), bucket("logs")];
		const { listBuckets, noticeUpdates } = setup({
			listBuckets: vi.fn<ListBuckets>(async () => nextBuckets),
		});

		await loadBuckets(connectionId);

		expect(listBuckets).toHaveBeenCalledWith(connectionId);
		expect(currentBuckets()).toBe(nextBuckets);
		expect(currentNotice()).toBeUndefined();
		expect(noticeUpdates).toEqual([loadingNotice, undefined]);
	});

	it("retains known discovered-bucket health across bucket refreshes", async () => {
		const providerOffline: NormalizedError = {
			category: "network",
			hint: "Check the network connection.",
			message: "The provider is offline.",
			title: "Provider offline",
		};
		setup({
			buckets: [bucket("healthy"), bucket("offline", { error: providerOffline, status: "error" })],
			listBuckets: vi.fn<ListBuckets>(async () => [
				bucket("healthy", { status: "unverified" }),
				bucket("offline", { status: "unverified" }),
				bucket("new", { status: "unverified" }),
				bucket("manual", { manuallyPinned: true, status: "verified" }),
			]),
		});

		await loadBuckets(connectionId, { preserveOnError: true });

		expect(currentBuckets()).toEqual([
			bucket("healthy"),
			bucket("offline", { error: providerOffline, status: "error" }),
			bucket("new", { status: "unverified" }),
			bucket("manual", { manuallyPinned: true, status: "verified" }),
		]);
	});

	it.each([
		{ case: "nothing is listed yet", buckets: [] as BucketSummary[] },
		{ case: "the listed bucket is unverified as well", buckets: [bucket("new", { status: "unverified" })] },
	])("keeps the discovered list as is when $case", async ({ buckets }) => {
		const discovered = [bucket("new", { status: "unverified" })];
		setup({ buckets, listBuckets: vi.fn<ListBuckets>(async () => discovered) });

		await loadBuckets(connectionId);

		expect(currentBuckets()).toBe(discovered);
	});

	it("clears discovered buckets after ordinary discovery failures", async () => {
		setup({
			buckets: [bucket("existing")],
			listBuckets: failingListBuckets(new Error("ListBuckets is disabled.")),
		});

		await loadBuckets(connectionId);

		expect(currentBuckets()).toEqual([]);
		expect(currentNotice()).toEqual({
			kind: "error",
			message: "ListBuckets is disabled.",
			title: "Bucket discovery failed",
		});
	});

	it("preserves discovered buckets after refresh failures", async () => {
		const existing = [bucket("existing")];
		const { noticeUpdates } = setup({
			buckets: existing,
			listBuckets: failingListBuckets(new Error("Bucket discovery denied.")),
		});

		await loadBuckets(connectionId, { preserveOnError: true });

		expect(currentBuckets()).toBe(existing);
		expect(currentNotice()).toEqual({
			kind: "error",
			message: "Bucket discovery denied.",
			title: "Bucket refresh failed",
		});
		expect(noticeUpdates[0]).toEqual(refreshingNotice);
	});

	it("ignores superseded bucket list responses without clearing the current loading notice", async () => {
		const response = Promise.withResolvers<BucketSummary[]>();
		const { noticeUpdates } = setup({ listBuckets: vi.fn<ListBuckets>(() => response.promise) });

		const load = loadBuckets(connectionId);
		beginBucketListRequest();
		response.resolve([bucket("stale")]);
		await load;

		expect(currentBuckets()).toEqual([]);
		expect(currentNotice()).toEqual(loadingNotice);
		expect(noticeUpdates).toEqual([loadingNotice]);
	});

	it.each([
		{
			case: "ignores bucket list responses",
			buckets: [] as BucketSummary[],
			listBuckets: (): ListBuckets => vi.fn<ListBuckets>(async () => [bucket("stale")]),
			options: { source },
			expectedBuckets: [] as BucketSummary[],
			expectedNoticeUpdates: [loadingNotice, undefined],
		},
		{
			case: "does not surface bucket list failures",
			buckets: [bucket("existing")],
			listBuckets: (): ListBuckets => failingListBuckets(new Error("Bucket discovery denied.")),
			options: { source, preserveOnError: true },
			expectedBuckets: [bucket("existing")],
			expectedNoticeUpdates: [refreshingNotice, undefined],
		},
	])("$case after the expected source changes", async (row) => {
		const { noticeUpdates } = setup({
			activeTabId: "tab-other" as TabId,
			buckets: row.buckets,
			listBuckets: row.listBuckets(),
		});

		await loadBuckets(connectionId, row.options);

		expect(currentBuckets()).toEqual(row.expectedBuckets);
		expect(currentNotice()).toBeUndefined();
		expect(noticeUpdates).toEqual(row.expectedNoticeUpdates);
	});

	it("invalidates bucket list requests and clears notices", () => {
		setup({ notice: { kind: "error", message: "ListBuckets is disabled." } });
		const requestId = beginBucketListRequest();

		invalidateBucketListLoad();

		expect(isCurrentBucketListRequest(requestId)).toBe(false);
		expect(currentNotice()).toBeUndefined();
	});
});

describe("loading the bucket list with a visible bucket", () => {
	it("loads bucket lists with a guaranteed visible bucket", async () => {
		setup({ listBuckets: vi.fn<ListBuckets>(async () => [bucket("example-backups")]) });

		await loadBucketsWithVisibleBucket(connectionId, "manual-bucket");

		expect(currentBuckets()).toEqual([
			bucket("example-backups"),
			{
				name: "manual-bucket",
				status: "unverified",
				manuallyPinned: true,
			},
		]);
		expect(currentNotice()).toBeUndefined();
	});

	it("does not downgrade a visible bucket verified while discovery is pending", async () => {
		setup({
			buckets: [bucket("example-backups")],
			listBuckets: vi.fn<ListBuckets>(async () => [bucket("example-backups", { status: "unverified" })]),
		});

		await loadBucketsWithVisibleBucket(connectionId, "example-backups");

		expect(currentBuckets()).toEqual([bucket("example-backups")]);
	});

	it("falls back to the visible bucket when visible-bucket discovery fails", async () => {
		setup({
			buckets: [bucket("existing")],
			listBuckets: failingListBuckets(new Error("Bucket discovery denied.")),
		});

		await loadBucketsWithVisibleBucket(connectionId, "manual-bucket", {
			showErrorNotice: true,
		});

		expect(currentBuckets()).toEqual([
			bucket("existing"),
			{
				name: "manual-bucket",
				status: "unverified",
				manuallyPinned: true,
			},
		]);
		expect(currentNotice()).toEqual({
			kind: "error",
			message: "Bucket discovery denied.",
			title: "Bucket discovery failed",
		});
	});

	it("reports a generic message when discovery fails without an error", async () => {
		setup({ listBuckets: failingListBuckets("closed") });

		await loadBucketsWithVisibleBucket(connectionId, "manual-bucket", { showErrorNotice: true });

		expect(currentNotice()).toEqual({
			kind: "error",
			message: "Bucket discovery failed.",
			title: "Bucket discovery failed",
		});
	});

	it("lists only the visible bucket, without a notice, when discovery fails silently", async () => {
		setup({ listBuckets: failingListBuckets(normalizedError) });

		await loadBucketsWithVisibleBucket(connectionId, "example-backups");

		expect(currentBuckets()).toEqual([
			{
				manuallyPinned: true,
				name: "example-backups",
				status: "unverified",
			},
		]);
		expect(currentNotice()).toBeUndefined();
	});

	it("leaves an already listed bucket alone and reports the provider's recovery hint", async () => {
		const existing = [bucket("example-backups")];
		setup({ buckets: existing, listBuckets: failingListBuckets(normalizedError) });

		await loadBucketsWithVisibleBucket(connectionId, "example-backups", { showErrorNotice: true });

		expect(currentBuckets()).toBe(existing);
		expect(currentNotice()).toEqual({
			kind: "error",
			message: "Bucket discovery was denied.",
			recovery: "Manually pin buckets when ListBuckets is unavailable.",
			title: "Bucket discovery failed",
		});
	});

	it("does not add visible fallback buckets after the expected source changes", async () => {
		const { noticeUpdates } = setup({
			activeTabId: "tab-other" as TabId,
			buckets: [bucket("existing")],
			listBuckets: failingListBuckets(new Error("Bucket discovery denied.")),
		});

		await loadBucketsWithVisibleBucket(connectionId, "manual-bucket", {
			showErrorNotice: true,
			source,
		});

		expect(currentBuckets()).toEqual([bucket("existing")]);
		expect(currentNotice()).toBeUndefined();
		expect(noticeUpdates).toEqual([loadingNotice, undefined]);
	});
});

describe("updating a visible bucket's status", () => {
	it("adds buckets that are not listed yet as pinned", () => {
		setup();

		updateVisibleBucketStatus("example-backups", "verified");

		expect(currentBuckets()).toEqual([
			{
				error: undefined,
				manuallyPinned: true,
				name: "example-backups",
				status: "verified",
			},
		]);
	});

	it("records the error of a listed bucket and clears it once the bucket verifies", () => {
		setup({ buckets: [bucket("example-backups")] });

		updateVisibleBucketStatus("example-backups", "error", normalizedError);

		expect(currentBuckets()).toEqual([
			{
				error: normalizedError,
				manuallyPinned: false,
				name: "example-backups",
				status: "error",
			},
		]);

		updateVisibleBucketStatus("example-backups", "verified");

		expect(currentBuckets()).toEqual([
			{
				error: undefined,
				manuallyPinned: false,
				name: "example-backups",
				status: "verified",
			},
		]);
	});
});
