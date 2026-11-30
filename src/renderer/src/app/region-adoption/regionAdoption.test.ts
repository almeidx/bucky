/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, NormalizedError, RendererSnapshot } from "../../../../shared/types.js";
import { type DialogState, getDialogState, setDialog } from "../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { getRendererConnections, getRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import {
	confirmRegionAdoption,
	isStaleRegionAdoptionDialog,
	type RegionAdoptionDeps,
	regionAdoptionRetryTarget,
	regionAdoptionSaveFailureObjectPage,
	STALE_REGION_ADOPTION_STATUS,
	staleRegionAdoptionObjectPage,
} from "./regionAdoption.js";

type RegionMismatchDialog = Extract<DialogState, { kind: "region-mismatch" }>;
type RememberBucketRegion = BuckyApi["rememberBucketRegion"];

const readyPage: ObjectPageState = {
	rows: [],
	isTruncated: false,
	loading: false,
	status: "Ready.",
	fullyLoaded: true,
};

function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function regionDialog(overrides: Partial<RegionMismatchDialog> = {}): RegionMismatchDialog {
	return {
		kind: "region-mismatch",
		connectionId,
		bucket: "example-backups",
		currentRegion: "us-east-1",
		correctRegion: "eu-west-1",
		retryTab: activeTab(),
		retryPath: undefined,
		...overrides,
	};
}

/** The snapshot the main process returns once the bucket's region is remembered. */
function adoptedSnapshot(tab = activeTab()): RendererSnapshot {
	const snapshot = makeSnapshot(makeState(tab));
	snapshot.config.connections[0]!.bucketRegions = { "example-backups": "eu-west-1" };
	return snapshot;
}

/** A mismatch for a region other than the adopted one, which would be offered if adoption had not been tried. */
function otherRegionMismatch(): NormalizedError {
	return {
		category: "region-mismatch",
		correctRegion: "ap-south-1",
		hint: "Adopt the detected bucket region.",
		message: "The bucket appears to live in ap-south-1.",
		title: "Bucket region mismatch",
	};
}

function failingRememberBucketRegion() {
	return vi.fn<RememberBucketRegion>(async () => {
		throw new Error("Config store unavailable.");
	});
}

function setup(options: { activeTab?: BrowseTabState; api?: Partial<BuckyApi>; dialog?: DialogState } = {}) {
	const snapshot = makeSnapshot(makeState(options.activeTab ?? activeTab()));
	setRendererSnapshot(snapshot);
	setObjectPage(readyPage);
	if (options.dialog) {
		setDialog(options.dialog);
	}
	const api = installMockApi(snapshot, {
		rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => adoptedSnapshot()),
		...options.api,
	});
	const deps: RegionAdoptionDeps = {
		cleanupActions: { clearInspectorDetails: vi.fn<() => void>() },
		isRowSoftCeilingReached: vi.fn<RegionAdoptionDeps["isRowSoftCeilingReached"]>(() => false),
		loadBucketsWithVisibleBucket: vi.fn<RegionAdoptionDeps["loadBucketsWithVisibleBucket"]>(async () => undefined),
		loadObjectDetailsForLocation: vi.fn<RegionAdoptionDeps["loadObjectDetailsForLocation"]>(async () => undefined),
		openRowSoftCeilingDialog: vi.fn<RegionAdoptionDeps["openRowSoftCeilingDialog"]>(),
		updateVisibleBucketStatus: vi.fn<RegionAdoptionDeps["updateVisibleBucketStatus"]>(),
	};
	return { api, deps, snapshot };
}

describe("confirmRegionAdoption", () => {
	it("ignores confirmation when no region mismatch dialog is active", async () => {
		const { api, deps, snapshot } = setup();

		await confirmRegionAdoption(deps);

		expect(api.rememberBucketRegion).not.toHaveBeenCalled();
		expect(getRendererSnapshot()).toBe(snapshot);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Ready.");
	});

	it("remembers the bucket region, closes the dialog, and refreshes the active prefix", async () => {
		const { api, deps } = setup({ dialog: regionDialog() });

		await confirmRegionAdoption(deps);

		expect(api.rememberBucketRegion).toHaveBeenCalledWith(connectionId, "example-backups", "eu-west-1");
		expect(getRendererConnections()[0]?.bucketRegions).toEqual({ "example-backups": "eu-west-1" });
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(api.listPrefix).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			prefix: "logs/",
			requestId: "prefix-1",
		});
		expect(api.directJump).not.toHaveBeenCalled();
	});

	it("does not offer adoption again when the refreshed prefix still reports a region mismatch", async () => {
		const mismatch = otherRegionMismatch();
		const { deps } = setup({
			api: {
				listPrefix: vi.fn<BuckyApi["listPrefix"]>(async () => {
					throw mismatch;
				}),
			},
			dialog: regionDialog(),
		});

		await confirmRegionAdoption(deps);

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(deps.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "error", mismatch);
		expect(getObjectPage()).toMatchObject({ loading: false, status: mismatch.message });
	});

	it("retries the original direct path after successful region adoption", async () => {
		const mismatch = otherRegionMismatch();
		let pageWhileResolving: ObjectPageState | undefined;
		const { api, deps } = setup({
			api: {
				directJump: vi.fn<BuckyApi["directJump"]>(async () => {
					pageWhileResolving = getObjectPage();
					throw mismatch;
				}),
			},
			dialog: regionDialog({
				feedbackTarget: "field",
				retryPath: "s3://example-backups/logs/",
			}),
		});

		await confirmRegionAdoption(deps);

		expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "s3://example-backups/logs/");
		expect(api.listPrefix).not.toHaveBeenCalled();
		expect(pageWhileResolving).toMatchObject({
			directJumpFeedback: "field",
			directJumpSubmittedValue: "s3://example-backups/logs/",
		});
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toMatchObject({
			directJumpFeedback: "field",
			directJumpFieldError: mismatch.message,
			status: "Ready.",
		});
	});

	describe("guards", () => {
		const staleTab = () => activeTab({ prefix: "archive/" });

		it("closes stale dialogs when the active source changes while the region is being saved", async () => {
			const { api, deps } = setup({
				api: {
					rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => {
						setRendererSnapshot(makeSnapshot(makeState(staleTab())));
						return adoptedSnapshot(staleTab());
					}),
				},
				dialog: regionDialog(),
			});

			await confirmRegionAdoption(deps);

			expect(getRendererConnections()[0]?.bucketRegions).toEqual({ "example-backups": "eu-west-1" });
			expect(getDialogState()).toEqual({ kind: "none" });
			expect(getObjectPage().status).toBe(STALE_REGION_ADOPTION_STATUS);
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(api.directJump).not.toHaveBeenCalled();
		});

		it("does not retry when the remembered snapshot reports another active location", async () => {
			const { api, deps } = setup({
				api: { rememberBucketRegion: vi.fn<RememberBucketRegion>(async () => adoptedSnapshot(staleTab())) },
				dialog: regionDialog(),
			});

			await confirmRegionAdoption(deps);

			expect(getDialogState()).toEqual({ kind: "none" });
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(api.directJump).not.toHaveBeenCalled();
		});

		it("keeps active dialogs open when saving the remembered region fails", async () => {
			const dialog = regionDialog();
			const { api, deps, snapshot } = setup({
				api: { rememberBucketRegion: failingRememberBucketRegion() },
				dialog,
			});

			await confirmRegionAdoption(deps);

			expect(getRendererSnapshot()).toBe(snapshot);
			expect(getDialogState()).toEqual({ ...dialog, error: "Config store unavailable." });
			expect(getObjectPage().status).toBe("Bucket region save failed: Config store unavailable.");
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(api.directJump).not.toHaveBeenCalled();
		});

		it("closes stale dialogs instead of writing save failures", async () => {
			const { api, deps, snapshot } = setup({
				activeTab: staleTab(),
				api: { rememberBucketRegion: failingRememberBucketRegion() },
				dialog: regionDialog(),
			});

			await confirmRegionAdoption(deps);

			expect(getRendererSnapshot()).toBe(snapshot);
			expect(getDialogState()).toEqual({ kind: "none" });
			expect(getObjectPage().status).toBe(STALE_REGION_ADOPTION_STATUS);
			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(api.directJump).not.toHaveBeenCalled();
		});
	});
});

describe("region adoption retry state", () => {
	it("classifies stale dialogs and retry targets from active tab and snapshot state", () => {
		const tab = activeTab();
		const dialog = regionDialog({ retryTab: tab, retryPath: "s3://example-backups/logs/" });

		expect(isStaleRegionAdoptionDialog(dialog, tab)).toBe(false);
		expect(isStaleRegionAdoptionDialog(dialog, { ...tab, prefix: "archive/" })).toBe(true);
		expect(regionAdoptionRetryTarget(dialog, tab, makeState(tab))).toEqual({
			retryPath: "s3://example-backups/logs/",
			retryTab: tab,
			source: {
				bucket: "example-backups",
				connectionId,
				prefix: "logs/",
				tabId,
			},
		});
		expect(regionAdoptionRetryTarget(dialog, tab, makeState({ ...tab, prefix: "archive/" }))).toBeUndefined();
	});
});

describe("region adoption status state", () => {
	it("builds region adoption status page updates", () => {
		const page: ObjectPageState = { ...readyPage, loading: true, status: "Loading prefix.", fullyLoaded: false };

		expect(regionAdoptionSaveFailureObjectPage(page, "Config store unavailable.")).toEqual({
			...page,
			status: "Bucket region save failed: Config store unavailable.",
		});
		expect(staleRegionAdoptionObjectPage(page)).toEqual({
			...page,
			status: STALE_REGION_ADOPTION_STATUS,
		});
	});
});
