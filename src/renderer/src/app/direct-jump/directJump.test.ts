/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, DirectJumpResult, NormalizedError } from "../../../../shared/types.js";
import { getDialogState } from "../../state/dialogStore.js";
import {
	getFocusedRowId,
	getNavigationRowId,
	setFocusedRowId,
	setNavigationRowId,
} from "../../state/objectListFocusStore.js";
import { getObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { invalidateDirectJumpRequest } from "../request-guards/requestGuards.js";
import { type DirectJumpDeps, jumpPathFromTab } from "./directJump.js";
import { STALE_DIRECT_JUMP_STATUS } from "./directJumpState.js";

type DirectJump = BuckyApi["directJump"];

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

function bucketSwitchResult(): DirectJumpResult {
	return {
		bucket: "logs",
		prefix: "",
		treatedAs: "prefix",
		rows: {
			bucket: "logs",
			prefix: "",
			rows: [
				{
					id: "object:manifest.json",
					type: "object",
					key: "manifest.json",
					displayName: "manifest.json",
				},
			],
			isTruncated: false,
			loadedCount: 1,
			statusMessage: "End of prefix.",
		},
	};
}

/** Seeds an idle listing of the active tab and jumps to another bucket from it. */
function setup(
	options: {
		directJump?: DirectJump;
		isRowSoftCeilingReached?: DirectJumpDeps["isRowSoftCeilingReached"];
		loadBucketsWithVisibleBucket?: DirectJumpDeps["loadBucketsWithVisibleBucket"];
	} = {},
) {
	const snapshot = makeSnapshot(makeState(tab()));
	setRendererSnapshot(snapshot);
	setObjectPage({ rows: [], isTruncated: false, loading: false, status: "Ready.", fullyLoaded: true });
	const api = installMockApi(snapshot, {
		directJump: options.directJump ?? vi.fn<DirectJump>(async () => bucketSwitchResult()),
	});
	const deps = {
		cleanupActions: { clearInspectorDetails: vi.fn<() => void>() },
		isRowSoftCeilingReached: vi.fn<DirectJumpDeps["isRowSoftCeilingReached"]>(
			options.isRowSoftCeilingReached ?? (() => false),
		),
		loadBucketsWithVisibleBucket: vi.fn<DirectJumpDeps["loadBucketsWithVisibleBucket"]>(
			options.loadBucketsWithVisibleBucket ?? (async () => undefined),
		),
		loadObjectDetailsForLocation: vi.fn<DirectJumpDeps["loadObjectDetailsForLocation"]>(async () => undefined),
		openRowSoftCeilingDialog: vi.fn<DirectJumpDeps["openRowSoftCeilingDialog"]>(),
		updateVisibleBucketStatus: vi.fn<DirectJumpDeps["updateVisibleBucketStatus"]>(),
	};
	return { api, deps, run: () => jumpPathFromTab(deps, tab(), "s3://logs/") };
}

describe("jumpPathFromTab", () => {
	describe("staleness guards", () => {
		it("does not update the tab when a bucket-switch result becomes stale after loading the visible bucket", async () => {
			const { api, deps, run } = setup({
				loadBucketsWithVisibleBucket: async () => invalidateDirectJumpRequest(),
			});

			await run();

			expect(deps.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(connectionId, "logs", "unverified", {
				source: { tabId, connectionId },
			});
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getObjectPage().status).toBe("Resolving path.");
			expect(getDialogState()).toEqual({ kind: "none" });
		});

		it("writes stale status when the active tab changes after visible bucket loading", async () => {
			const { api, deps, run } = setup({
				loadBucketsWithVisibleBucket: async () =>
					setRendererSnapshot(makeSnapshot(makeState(tab({ prefix: "archive/" })))),
			});

			await run();

			expect(deps.loadBucketsWithVisibleBucket).toHaveBeenCalledOnce();
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getObjectPage().status).toBe(STALE_DIRECT_JUMP_STATUS);
			expect(getDialogState()).toEqual({ kind: "none" });
		});

		it("suppresses region adoption and bucket errors when rejected direct jumps are already stale", async () => {
			const regionMismatch: NormalizedError = {
				category: "region-mismatch",
				title: "Wrong region",
				message: "Use eu-west-1 for this bucket.",
				hint: "Remember the detected region.",
				correctRegion: "eu-west-1",
			};
			const { api, deps, run } = setup({
				directJump: vi.fn<DirectJump>(async () => {
					invalidateDirectJumpRequest();
					throw regionMismatch;
				}),
			});

			await run();

			expect(getDialogState()).toEqual({ kind: "none" });
			expect(deps.updateVisibleBucketStatus).not.toHaveBeenCalled();
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getObjectPage().status).toBe("Resolving path.");
		});
	});

	describe("row results", () => {
		it("clears the navigation anchor when the selected direct-jump key has no returned row", async () => {
			const { run } = setup({
				directJump: vi.fn<DirectJump>(async () => ({
					...bucketSwitchResult(),
					selectedKey: "missing.json",
				})),
			});
			setFocusedRowId("object:previous.json");
			setNavigationRowId("object:previous.json");

			await run();

			expect(getFocusedRowId()).toBeUndefined();
			expect(getNavigationRowId()).toBeUndefined();
		});

		it("opens the row soft-ceiling dialog when direct jump rows reach the configured ceiling", async () => {
			const { deps, run } = setup({ isRowSoftCeilingReached: () => true });

			await run();

			expect(deps.isRowSoftCeilingReached).toHaveBeenCalledWith(1, false);
			expect(deps.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
			expect(getObjectPage().status).toBe("Loaded 1 rows; row soft ceiling reached.");
		});
	});
});
