/* @vitest-environment happy-dom */

import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	BrowseTabState,
	HeadObjectDetails,
	NormalizedError,
	ObjectRow,
	PreviewResult,
} from "../../../../../shared/types.js";
import { invalidateObjectDetailsRequest } from "../../../app/request-guards/requestGuards.js";
import { bucketListStore } from "../../../state/bucketListStore.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { getDialogState } from "../../../state/dialogStore.js";
import {
	getInspectorDetails,
	objectDetailsStore,
	setInspector,
	setPreview,
} from "../../../state/objectDetailsStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { getObjectDetailsRequest, type ObjectDetailsRequestState } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	loadInspector,
	loadObjectDetailsForLocation,
	objectDetailsErrorMarksBucketError,
	openMetadataDialog,
	openPresignDialog,
	openTagsDialog,
} from "./objectDetails.js";

type HeadObject = BuckyApi["headObject"];

const bucket = "example-backups";
const key = "manifest.json";

const providerOffline = normalizedError("network", "The provider is offline.");
const objectPrivate = normalizedError("access-denied", "The object is private.");

describe("loadObjectDetailsForLocation", () => {
	it("loads details into the inspector and marks the bucket verified", async () => {
		const details = objectDetails();
		let requestWhileLoading: ObjectDetailsRequestState | undefined;
		const api = installMockApi(undefined, {
			headObject: vi.fn<HeadObject>(async () => {
				requestWhileLoading = getObjectDetailsRequest();
				return details;
			}),
		});
		const page = seedBrowser();

		await expect(loadObjectDetailsForLocation(connectionId, bucket, key, true)).resolves.toBe(details);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, key, true);
		expect(getInspectorDetails()).toBe(details);
		expect(requestWhileLoading).toEqual({
			bucket,
			connectionId,
			key,
			requestId: expect.any(Number),
			status: "loading",
		});
		expect(getObjectDetailsRequest()).toBeUndefined();
		expect(bucketStatuses()).toEqual([{ name: bucket, status: "verified", error: undefined }]);
		expect(getObjectPage()).toBe(page);
	});

	it("applies a load without an expected source when no tab is active", async () => {
		const details = objectDetails();
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => details) });

		await expect(loadObjectDetailsForLocation(connectionId, bucket, key)).resolves.toBe(details);

		expect(getInspectorDetails()).toBe(details);
	});

	it.each([
		{
			label: "marks provider-wide object detail failures on the bucket and object page",
			thrown: providerOffline as unknown,
			message: "The provider is offline.",
			expectedBucketStatuses: [{ name: bucket, status: "error", error: providerOffline }],
		},
		{
			label: "surfaces generic object detail failures without marking bucket status",
			thrown: "provider closed stream" as unknown,
			message: "Object details failed.",
			expectedBucketStatuses: [],
		},
		{
			label: "surfaces object-local normalized failures without marking bucket status",
			thrown: objectPrivate as unknown,
			message: "The object is private.",
			expectedBucketStatuses: [],
		},
		{
			label: "surfaces thrown Error messages without marking bucket status",
			thrown: new Error("Head request failed.") as unknown,
			message: "Head request failed.",
			expectedBucketStatuses: [],
		},
	])("$label", async ({ thrown, message, expectedBucketStatuses }) => {
		installMockApi(undefined, { headObject: throwingHeadObject(thrown) });
		const page = seedBrowser();

		await expect(loadObjectDetailsForLocation(connectionId, bucket, key)).resolves.toBeUndefined();

		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toEqual({
			bucket,
			connectionId,
			key,
			message,
			requestId: expect.any(Number),
			status: "error",
		});
		expect(bucketStatuses()).toEqual(expectedBucketStatuses);
		expect(getObjectPage()).toEqual({ ...page, loading: false, status: message });
	});

	it("preserves existing object page fields after detail failures", async () => {
		installMockApi(undefined, { headObject: throwingHeadObject(new Error("Head failed.")) });
		const row: ObjectRow = {
			id: "object:logs/current.json",
			type: "object",
			key: "logs/current.json",
			displayName: "current.json",
		};
		const page = seedBrowser({}, { rows: [row], continuationToken: "page-2", isTruncated: true });

		await loadObjectDetailsForLocation(connectionId, bucket, key);

		expect(getObjectPage()).toEqual({ ...page, loading: false, status: "Head failed." });
	});

	it.each([
		{
			label: "ignores stale detail load responses",
			headObject: () => superseded(async () => objectDetails()),
			tab: {},
			expectedSource: undefined,
		},
		{
			label: "ignores responses after the expected source changes",
			headObject: () => vi.fn<HeadObject>(async () => objectDetails()),
			tab: { prefix: "archive/" },
			expectedSource: source(),
		},
		{
			label: "ignores stale detail load failures",
			headObject: () => superseded(throwingHeadObject(providerOffline)),
			tab: {},
			expectedSource: undefined,
		},
		{
			label: "ignores failures after the expected source changes",
			headObject: () => throwingHeadObject(providerOffline),
			tab: { prefix: "archive/" },
			expectedSource: source(),
		},
	])("$label", async ({ headObject, tab, expectedSource }) => {
		const api = installMockApi(undefined, { headObject: headObject() });
		const page = seedBrowser(tab);

		await expect(
			loadObjectDetailsForLocation(connectionId, bucket, key, false, expectedSource),
		).resolves.toBeUndefined();

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toBeUndefined();
		expect(bucketStatuses()).toEqual([]);
		expect(getObjectPage()).toBe(page);
	});

	it("ignores responses for an expected source once no tab is active", async () => {
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => objectDetails()) });

		await expect(loadObjectDetailsForLocation(connectionId, bucket, key, false, source())).resolves.toBeUndefined();

		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toBeUndefined();
	});

	it("empties the inspector and shows the load as pending until it lands", async () => {
		const pending = Promise.withResolvers<HeadObjectDetails>();
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(() => pending.promise) });
		seedBrowser();
		setInspector(objectDetails({ key: "earlier.json" }));

		const load = loadObjectDetailsForLocation(connectionId, bucket, key);

		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toMatchObject({ bucket, connectionId, key, status: "loading" });
		pending.resolve(objectDetails());
		await load;
	});

	it("ignores detail loads superseded by newer overlapping requests", async () => {
		const staleDetails = objectDetails({ key: "stale.json" });
		const currentDetails = objectDetails({ key: "current.json" });
		const stale = Promise.withResolvers<HeadObjectDetails>();
		const current = Promise.withResolvers<HeadObjectDetails>();
		installMockApi(undefined, {
			headObject: vi.fn<HeadObject>((_connectionId, _bucket, requestedKey) =>
				requestedKey === "stale.json" ? stale.promise : current.promise,
			),
		});
		const page = seedBrowser();
		let bucketStatusUpdates = 0;
		const subscription = bucketListStore.subscribe(() => {
			bucketStatusUpdates += 1;
		});
		onTestFinished(() => subscription.unsubscribe());

		const staleLoad = loadObjectDetailsForLocation(connectionId, bucket, "stale.json");
		const currentLoad = loadObjectDetailsForLocation(connectionId, bucket, "current.json");

		current.resolve(currentDetails);
		await expect(currentLoad).resolves.toBe(currentDetails);
		stale.resolve(staleDetails);
		await expect(staleLoad).resolves.toBeUndefined();

		expect(getInspectorDetails()).toBe(currentDetails);
		expect(getObjectDetailsRequest()).toBeUndefined();
		expect(bucketStatusUpdates).toBe(1);
		expect(bucketStatuses()).toEqual([{ name: bucket, status: "verified", error: undefined }]);
		expect(getObjectPage()).toBe(page);
	});
});

describe("objectDetailsErrorMarksBucketError", () => {
	it("marks provider-wide object detail failures as bucket errors", () => {
		expect(objectDetailsErrorMarksBucketError(normalizedError("region-mismatch", "Provider failed."))).toBe(true);
		expect(objectDetailsErrorMarksBucketError(normalizedError("signature", "Provider failed."))).toBe(true);
		expect(objectDetailsErrorMarksBucketError(normalizedError("not-found", "Provider failed."))).toBe(false);
	});
});

describe("loadInspector", () => {
	it("loads untagged inspector details for the active bucket tab", async () => {
		const api = installMockApi();
		seedBrowser();

		await loadInspector(key);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
	});

	it("keeps the loaded details when the tab location changes during the load", async () => {
		const details = objectDetails();
		installMockApi(undefined, {
			headObject: vi.fn<HeadObject>(async () => {
				seedTab({ prefix: "archive/" });
				return details;
			}),
		});
		seedBrowser();

		await loadInspector(key);

		expect(getInspectorDetails()).toBe(details);
	});

	it("ignores non-bucket active tabs", async () => {
		const api = installMockApi();

		await loadInspector(key);
		seedTab({ bucket: undefined });
		await loadInspector(key);
		seedTab({ connectionId: undefined });
		await loadInspector(key);

		expect(api.headObject).not.toHaveBeenCalled();
	});
});

const dialogKey = "reports/manifest.json";
const dialogSource: DialogSource = { tabId, connectionId, bucket, prefix: "reports/" };

const dialogCases = [
	{
		kind: "metadata",
		includesTags: false,
		openDialog: openMetadataDialog,
		staleStatus: "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
	},
	{
		kind: "presign",
		includesTags: false,
		openDialog: openPresignDialog,
		staleStatus: "Presign selection changed. Select the object again to create a presigned URL.",
	},
	{
		kind: "tags",
		includesTags: true,
		openDialog: openTagsDialog,
		staleStatus: "Tag edit selection changed. Select the object again to edit tags.",
	},
] as const;

describe("object detail dialogs", () => {
	it.each(dialogCases)(
		"opens $kind dialogs after loading the preflight details",
		async ({ kind, includesTags, openDialog }) => {
			const api = installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => dialogDetails()) });
			const page = seedDialogBrowser();

			await openDialog(dialogKey);

			expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, dialogKey, includesTags);
			expect(getObjectPage()).toBe(page);
			expect(objectDetailsStore.state.preview).toBeUndefined();
			expect(getDialogState()).toMatchObject({ kind, source: dialogSource, key: dialogKey });
		},
	);

	it("builds tag dialog state from object tags", async () => {
		installMockApi(undefined, {
			headObject: vi.fn<HeadObject>(async () => dialogDetails({ tags: { env: "prod", owner: "ops" } })),
		});
		seedDialogBrowser();

		await openTagsDialog(dialogKey);

		expect(getDialogState()).toEqual({
			kind: "tags",
			source: dialogSource,
			key: dialogKey,
			tags: "env=prod\nowner=ops",
			original: { env: "prod", owner: "ops" },
		});
	});

	it("builds empty tag dialog state when object tags are missing", async () => {
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => dialogDetails({ tags: undefined })) });
		seedDialogBrowser();

		await openTagsDialog(dialogKey);

		expect(getDialogState()).toEqual({
			kind: "tags",
			source: dialogSource,
			key: dialogKey,
			tags: "",
			original: {},
		});
	});

	it("builds metadata dialog state with original normalized values", async () => {
		installMockApi(undefined, {
			headObject: vi.fn<HeadObject>(async () =>
				dialogDetails({
					cacheControl: "max-age=60",
					contentDisposition: "",
					contentEncoding: undefined,
					contentType: "application/json",
					metadata: { owner: "ops", trace: "abc123" },
					storageClass: "Glacier",
				}),
			),
		});
		seedDialogBrowser();

		await openMetadataDialog(dialogKey);

		expect(getDialogState()).toEqual({
			kind: "metadata",
			source: dialogSource,
			key: dialogKey,
			contentType: "application/json",
			contentDisposition: "",
			contentEncoding: "",
			cacheControl: "max-age=60",
			userMetadata: "owner=ops\ntrace=abc123",
			storageClass: "Glacier",
			original: {
				contentType: "application/json",
				contentDisposition: undefined,
				contentEncoding: undefined,
				cacheControl: "max-age=60",
				userMetadata: { owner: "ops", trace: "abc123" },
			},
		});
	});

	it("builds presign dialog state with default expiry", async () => {
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => dialogDetails()) });
		seedDialogBrowser();

		await openPresignDialog(dialogKey);

		expect(getDialogState()).toEqual({
			kind: "presign",
			source: dialogSource,
			key: dialogKey,
			expires: 3600,
			filename: "",
		});
	});

	it("ignores dialog opens without an active object source", async () => {
		const api = installMockApi();
		const page = seedDialogBrowser({ bucket: undefined });

		await openTagsDialog(dialogKey);

		expect(api.headObject).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});

	it("keeps active preflight misses quiet", async () => {
		const api = installMockApi(undefined, { headObject: superseded(async () => dialogDetails()) });
		const page = seedDialogBrowser();

		await openMetadataDialog(dialogKey);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, dialogKey, false);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
		expect(getObjectPage().status).toBe("Ready.");
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});

	it("keeps successful opens active even if the latest tab changes after preflight", async () => {
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => dialogDetails()) });
		const page = seedDialogBrowser();
		// The bucket status update runs after the load accepted its response, so
		// moving the tab there is a navigation that lands once preflight is over.
		const subscription = bucketListStore.subscribe(() => seedTab({ prefix: "archive/" }));
		onTestFinished(() => subscription.unsubscribe());

		await openTagsDialog(dialogKey);

		expect(getObjectPage()).toBe(page);
		expect(getDialogState()).toMatchObject({ kind: "tags", source: dialogSource, key: dialogKey });
		expect(objectDetailsStore.state.preview).toBeUndefined();
	});

	it.each(dialogCases)("records stale preflight misses for $kind dialogs", async ({ openDialog, staleStatus }) => {
		const api = installMockApi(undefined, {
			headObject: vi.fn<HeadObject>(async () => {
				seedTab({ prefix: "archive/" });
				return dialogDetails();
			}),
		});
		const page = seedDialogBrowser();

		await openDialog(dialogKey);

		expect(api.headObject).toHaveBeenCalledOnce();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({ ...page, status: staleStatus });
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});

	it("records stale preflight misses when the latest active tab is gone", async () => {
		installMockApi(undefined, {
			headObject: vi.fn<HeadObject>(async () => {
				setRendererSnapshot(undefined);
				return dialogDetails();
			}),
		});
		const page = seedDialogBrowser({}, { continuationToken: "page-2", isTruncated: true, fullyLoaded: false });

		await openPresignDialog(dialogKey);

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({
			...page,
			status: "Presign selection changed. Select the object again to create a presigned URL.",
		});
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});
});

function bucketStatuses() {
	return bucketListStore.state.buckets.map(({ name, status, error }) => ({ name, status, error }));
}

/** A head request during which a newer details load or an inspector reset supersedes this one. */
function superseded(headObject: HeadObject) {
	return vi.fn<HeadObject>((...args) => {
		invalidateObjectDetailsRequest();
		return headObject(...args);
	});
}

function seedTab(patch: Partial<BrowseTabState> = {}): void {
	setRendererSnapshot(makeSnapshot(makeState({ loaded: true, ...patch })));
}

function seedBrowser(tab: Partial<BrowseTabState> = {}, pagePatch: Partial<ObjectPageState> = {}): ObjectPageState {
	seedTab(tab);
	const page: ObjectPageState = {
		rows: [],
		isTruncated: false,
		loading: true,
		status: "Loading details...",
		fullyLoaded: false,
		...pagePatch,
	};
	setObjectPage(page);
	return page;
}

function seedDialogBrowser(
	tab: Partial<BrowseTabState> = {},
	pagePatch: Partial<ObjectPageState> = {},
): ObjectPageState {
	setPreview(openPreview());
	return seedBrowser(
		{ prefix: "reports/", ...tab },
		{ loading: false, status: "Ready.", fullyLoaded: true, ...pagePatch },
	);
}

function source(): DialogSource {
	return { tabId, connectionId, bucket, prefix: "" };
}

function objectDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
	const objectKey = patch.key ?? key;
	return {
		bucket,
		key: objectKey,
		escapedKey: objectKey,
		s3Uri: `s3://${bucket}/${objectKey}`,
		size: 3481,
		contentType: "application/json",
		metadata: {},
		...patch,
	};
}

function dialogDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
	return objectDetails({
		checksum: { sha256: "abc123" },
		contentDisposition: undefined,
		contentEncoding: undefined,
		detectedRegion: "us-east-1",
		etag: "3fb17d47-1",
		key: dialogKey,
		lastModified: "2026-06-22T00:00:00.000Z",
		metadata: { owner: "ops" },
		storageClass: "Standard",
		tags: { env: "prod" },
		...patch,
	});
}

function openPreview(): PreviewResult {
	return {
		bytesFetched: 2,
		contentType: "application/json",
		kind: "text",
		text: "{}",
		title: "manifest.json",
	};
}

function throwingHeadObject(thrown: unknown) {
	return vi.fn<HeadObject>(async () => {
		throw thrown;
	});
}

function normalizedError(category: NormalizedError["category"], message: string): NormalizedError {
	return {
		category,
		title: "Provider error",
		message,
		hint: "Try again.",
	};
}
