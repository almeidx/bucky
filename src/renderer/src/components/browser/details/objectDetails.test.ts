/* @vitest-environment happy-dom */

import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type {
	BrowseTabState,
	HeadObjectDetails,
	NormalizedError,
	ObjectRow,
	PreviewResult,
} from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { getInspectorDetails, objectDetailsStore, setPreview } from "../../../state/objectDetailsStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { getObjectDetailsRequest, type ObjectDetailsRequestState } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	loadInspector,
	loadObjectDetailsForLocation,
	type ObjectDetailsDeps,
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
		const deps = detailsDeps();

		await expect(loadObjectDetailsForLocation(deps, connectionId, bucket, key, true)).resolves.toBe(details);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, key, true);
		expect(getInspectorDetails()).toBe(details);
		expect(requestWhileLoading).toEqual({ bucket, connectionId, key, requestId: 1, status: "loading" });
		expect(getObjectDetailsRequest()).toBeUndefined();
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith(bucket, "verified");
		expect(getObjectPage()).toBe(page);
	});

	it("applies a load without an expected source when no tab is active", async () => {
		const details = objectDetails();
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => details) });

		await expect(loadObjectDetailsForLocation(detailsDeps(), connectionId, bucket, key)).resolves.toBe(details);

		expect(getInspectorDetails()).toBe(details);
	});

	it.each([
		{
			label: "marks provider-wide object detail failures on the bucket and object page",
			thrown: providerOffline as unknown,
			message: "The provider is offline.",
			bucketStatusCalls: [[bucket, "error", providerOffline]],
		},
		{
			label: "surfaces generic object detail failures without marking bucket status",
			thrown: "provider closed stream" as unknown,
			message: "Object details failed.",
			bucketStatusCalls: [],
		},
		{
			label: "surfaces object-local normalized failures without marking bucket status",
			thrown: objectPrivate as unknown,
			message: "The object is private.",
			bucketStatusCalls: [],
		},
		{
			label: "surfaces thrown Error messages without marking bucket status",
			thrown: new Error("Head request failed.") as unknown,
			message: "Head request failed.",
			bucketStatusCalls: [],
		},
	])("$label", async ({ thrown, message, bucketStatusCalls }) => {
		installMockApi(undefined, { headObject: throwingHeadObject(thrown) });
		const page = seedBrowser();
		const deps = detailsDeps();

		await expect(loadObjectDetailsForLocation(deps, connectionId, bucket, key)).resolves.toBeUndefined();

		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toEqual({
			bucket,
			connectionId,
			key,
			message,
			requestId: 1,
			status: "error",
		});
		expect(deps.updateVisibleBucketStatus.mock.calls).toEqual(bucketStatusCalls);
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

		await loadObjectDetailsForLocation(detailsDeps(), connectionId, bucket, key);

		expect(getObjectPage()).toEqual({ ...page, loading: false, status: "Head failed." });
	});

	it.each([
		{
			label: "ignores stale detail load responses",
			headObject: () => vi.fn<HeadObject>(async () => objectDetails()),
			deps: () => detailsDeps(() => false),
			tab: {},
			expectedSource: undefined,
		},
		{
			label: "ignores responses after the expected source changes",
			headObject: () => vi.fn<HeadObject>(async () => objectDetails()),
			deps: () => detailsDeps(),
			tab: { prefix: "archive/" },
			expectedSource: source(),
		},
		{
			label: "ignores stale detail load failures",
			headObject: () => throwingHeadObject(providerOffline),
			deps: () => detailsDeps(() => false),
			tab: {},
			expectedSource: undefined,
		},
		{
			label: "ignores failures after the expected source changes",
			headObject: () => throwingHeadObject(providerOffline),
			deps: () => detailsDeps(),
			tab: { prefix: "archive/" },
			expectedSource: source(),
		},
	])("$label", async ({ headObject, deps: makeDeps, tab, expectedSource }) => {
		const api = installMockApi(undefined, { headObject: headObject() });
		const page = seedBrowser(tab);
		const deps = makeDeps();

		await expect(
			loadObjectDetailsForLocation(deps, connectionId, bucket, key, false, expectedSource),
		).resolves.toBeUndefined();

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, key, false);
		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toBeUndefined();
		expect(deps.updateVisibleBucketStatus).not.toHaveBeenCalled();
		expect(getObjectPage()).toBe(page);
	});

	it("ignores responses for an expected source once no tab is active", async () => {
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => objectDetails()) });

		await expect(
			loadObjectDetailsForLocation(detailsDeps(), connectionId, bucket, key, false, source()),
		).resolves.toBeUndefined();

		expect(getInspectorDetails()).toBeUndefined();
		expect(getObjectDetailsRequest()).toBeUndefined();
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
		const deps = detailsDeps();

		const staleLoad = loadObjectDetailsForLocation(deps, connectionId, bucket, "stale.json");
		const currentLoad = loadObjectDetailsForLocation(deps, connectionId, bucket, "current.json");

		current.resolve(currentDetails);
		await expect(currentLoad).resolves.toBe(currentDetails);
		stale.resolve(staleDetails);
		await expect(staleLoad).resolves.toBeUndefined();

		expect(getInspectorDetails()).toBe(currentDetails);
		expect(getObjectDetailsRequest()).toBeUndefined();
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledTimes(1);
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith(bucket, "verified");
		expect(getObjectPage()).toBe(page);
	});
});

describe("loadInspector", () => {
	it.each([
		{ label: "loads inspector details for the active bucket tab", withTags: true },
		{ label: "uses the non-tagged inspector load by default", withTags: undefined },
	])("$label", async ({ withTags }) => {
		const api = installMockApi();
		seedBrowser();

		await loadInspector(detailsDeps(), key, withTags);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, key, withTags ?? false);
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

		await loadInspector(detailsDeps(), key);

		expect(getInspectorDetails()).toBe(details);
	});

	it("ignores non-bucket active tabs", async () => {
		const api = installMockApi();
		const deps = detailsDeps();

		await loadInspector(deps, key);
		seedTab({ bucket: undefined });
		await loadInspector(deps, key);
		seedTab({ connectionId: undefined });
		await loadInspector(deps, key);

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

			await openDialog(detailsDeps(), dialogKey);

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

		await openTagsDialog(detailsDeps(), dialogKey);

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

		await openTagsDialog(detailsDeps(), dialogKey);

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

		await openMetadataDialog(detailsDeps(), dialogKey);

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

		await openPresignDialog(detailsDeps(), dialogKey);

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

		await openTagsDialog(detailsDeps(), dialogKey);

		expect(api.headObject).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});

	it("keeps active preflight misses quiet", async () => {
		const api = installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => dialogDetails()) });
		const page = seedDialogBrowser();

		await openMetadataDialog(
			detailsDeps(() => false),
			dialogKey,
		);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, dialogKey, false);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toBe(page);
		expect(getObjectPage().status).toBe("Ready.");
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});

	it("keeps successful opens active even if the latest tab changes after preflight", async () => {
		installMockApi(undefined, { headObject: vi.fn<HeadObject>(async () => dialogDetails()) });
		const page = seedDialogBrowser();
		const deps = detailsDeps();
		// The bucket status update runs after the load accepted its response, so
		// moving the tab there is a navigation that lands once preflight is over.
		deps.updateVisibleBucketStatus.mockImplementation(() => seedTab({ prefix: "archive/" }));

		await openTagsDialog(deps, dialogKey);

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

		await openDialog(detailsDeps(), dialogKey);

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

		await openPresignDialog(detailsDeps(), dialogKey);

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({
			...page,
			status: "Presign selection changed. Select the object again to create a presigned URL.",
		});
		expect(objectDetailsStore.state.preview).toEqual(openPreview());
	});
});

// Stands in for the browser cleanup and bucket features, which hand these in
// until they are module functions: request ids count up and the latest one is
// current unless a test says otherwise.
function detailsDeps(isCurrentObjectDetailsLoad?: ObjectDetailsDeps["isCurrentObjectDetailsLoad"]) {
	let latestRequestId = 0;
	return {
		beginObjectDetailsLoad: () => {
			latestRequestId += 1;
			return latestRequestId;
		},
		isCurrentObjectDetailsLoad: isCurrentObjectDetailsLoad ?? ((requestId) => requestId === latestRequestId),
		updateVisibleBucketStatus: vi.fn<ObjectDetailsDeps["updateVisibleBucketStatus"]>(),
	} satisfies ObjectDetailsDeps;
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
