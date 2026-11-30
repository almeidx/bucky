/* @vitest-environment happy-dom */
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	ConnectionMetadata,
	ListPrefixResult,
	NormalizedError,
	ObjectRow,
	RendererSnapshot,
} from "../../../../shared/types.js";
import {
	beginPageListRequest,
	cancelPageListRequest,
	invalidatePageListRequest,
	isCurrentPageListRequest,
} from "../../app/request-guards/requestGuards.js";
import { resetAppSession } from "../../state/appSession.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, objectPageStore, setObjectPage } from "../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { requestLifecycleStore } from "../../state/requestLifecycleStore.js";
import { nextTick } from "../../test/appTestAsync.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { loadInitialSnapshot } from "./startup.js";

type ListPrefix = BuckyApi["listPrefix"];
type UpdateTab = BuckyApi["updateTab"];

const STALE_ACTIVATION_STATUS = "Tab activation changed. Select the tab again to load it.";

const regionError: NormalizedError = {
	category: "region-mismatch",
	correctRegion: "eu-west-1",
	hint: "Adopt the detected bucket region.",
	message: "The bucket appears to live in a different region.",
	title: "Bucket region mismatch",
};

function tab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		...overrides,
	};
}

function otherTab(): BrowseTabState {
	return tab({ prefix: "archive/" });
}

function row(key: string): ObjectRow {
	return {
		displayName: key.split("/").at(-1) ?? key,
		id: `object:${key}`,
		key,
		size: 12,
		type: "object",
	};
}

function listResult(overrides: Partial<ListPrefixResult> = {}): ListPrefixResult {
	return {
		bucket: "example-backups",
		prefix: "logs/",
		rows: [row("logs/report.txt")],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
		...overrides,
	};
}

/** A page that is already listing, as it is once the startup prefix load has begun. */
function loadingObjectPage(): ObjectPageState {
	return {
		rows: [row("logs/report.txt")],
		continuationToken: "next-token",
		isTruncated: true,
		loading: true,
		status: "Loading prefix.",
		fullyLoaded: false,
	};
}

function snapshot(
	options: { activeTab?: BrowseTabState; connection?: Partial<ConnectionMetadata>; rowSoftCeiling?: number } = {},
): RendererSnapshot {
	const base = makeSnapshot(makeState(options.activeTab ?? tab()));
	return {
		...base,
		config: {
			...base.config,
			rowSoftCeiling: options.rowSoftCeiling ?? 1000,
			connections: base.config.connections.map((connection) => ({ ...connection, ...options.connection })),
		},
	};
}

/** Installs an api whose startup snapshot has `active` as its active tab; startup itself runs through `run`. */
function setup(
	options: {
		active?: BrowseTabState;
		connection?: Partial<ConnectionMetadata>;
		listPrefix?: ListPrefix;
		page?: ObjectPageState;
		rowSoftCeiling?: number;
		updateTab?: UpdateTab;
	} = {},
) {
	const active = options.active ?? tab();
	const next = snapshot({
		activeTab: active,
		connection: options.connection,
		rowSoftCeiling: options.rowSoftCeiling,
	});
	if (options.page) {
		setObjectPage(options.page);
	}
	const api = installMockApi(next, {
		snapshot: vi.fn<BuckyApi["snapshot"]>(async () => next),
		listPrefix: options.listPrefix ?? vi.fn<ListPrefix>(async () => listResult()),
		...(options.updateTab ? { updateTab: options.updateTab } : {}),
	});
	return {
		active,
		api,
		next,
		/** Resolves once the snapshot is applied and the startup list call is in flight. */
		start: loadInitialSnapshot,
		async run(): Promise<void> {
			await loadInitialSnapshot();
			await nextTick();
		},
	};
}

function failingList(error: unknown): ListPrefix {
	return vi.fn<ListPrefix>(async () => {
		throw error;
	});
}

/** A list call the test settles itself, so it can act while the startup load is in flight. */
function pendingList() {
	const list = Promise.withResolvers<ListPrefixResult>();
	return {
		listPrefix: vi.fn<ListPrefix>(() => list.promise),
		settle(listError: unknown): void {
			if (listError) {
				list.reject(listError);
			} else {
				list.resolve(listResult());
			}
		},
	};
}

function pageListRequest() {
	return requestLifecycleStore.state.pageListRequest;
}

describe("startup prefix load", () => {
	describe("request lifecycle", () => {
		it.each([
			{ name: "a connection and bucket", active: tab({ bucket: undefined, connectionId: undefined }) },
			{ name: "a connection", active: tab({ connectionId: undefined }) },
			{ name: "a bucket", active: tab({ bucket: undefined }) },
		])("does nothing for active tabs without $name", async ({ active }) => {
			const { api, run } = setup({ active });
			const page = getObjectPage();

			await run();

			expect(api.listPrefix).not.toHaveBeenCalled();
			expect(pageListRequest()).toBeUndefined();
			expect(getObjectPage()).toBe(page);
		});

		it("starts and finishes a refresh request around the startup list call", async () => {
			const { listPrefix, settle } = pendingList();
			const { api, start } = setup({ listPrefix });

			await start();

			expect(pageListRequest()).toEqual({
				requestId: "prefix-1",
				kind: "refresh",
				canceling: false,
				allowRefreshSupersession: true,
			});
			expect(getObjectPage()).toMatchObject({ loading: true, status: "Loading prefix." });
			expect(api.listPrefix).toHaveBeenCalledWith({
				connectionId,
				bucket: "example-backups",
				prefix: "logs/",
				requestId: "prefix-1",
			});

			settle(undefined);
			await nextTick();

			expect(pageListRequest()).toBeUndefined();
		});
	});

	describe("successful loads", () => {
		it("loads the startup prefix, persists tab state, and opens the soft-ceiling dialog", async () => {
			const rows = [row("logs/a.txt"), row("logs/b.txt")];
			const { active, api, next, run } = setup({
				// The ceiling that counts is the startup snapshot's, whatever the store holds by the time the list returns.
				listPrefix: vi.fn<ListPrefix>(async () => {
					setRendererSnapshot(
						(current) => current && { ...current, config: { ...current.config, rowSoftCeiling: 1000 } },
					);
					return listResult({ rows, isTruncated: true });
				}),
				rowSoftCeiling: 2,
			});

			await run();

			expect(getObjectPage()).toMatchObject({
				rows,
				loading: false,
				status: "Loaded 2 rows; row soft ceiling reached.",
				fullyLoaded: false,
			});
			expect(getDialogState()).toEqual({ kind: "row-ceiling", loadedCount: 2, ceiling: 2, nextCeiling: 1002 });
			expect(api.updateTab).toHaveBeenCalledWith({
				...active,
				loaded: true,
				selectedKeys: [],
				selectedRowIds: [],
			});
			expect(getRendererSnapshot()?.state).toEqual({ ...next.state, tabs: [{ ...active, loaded: true }] });
			expect(pageListRequest()).toBeUndefined();
		});

		it("leaves the soft-ceiling dialog closed while the listing stays under the ceiling", async () => {
			const { run } = setup();

			await run();

			expect(getObjectPage()).toMatchObject({ loading: false, status: "End of prefix.", fullyLoaded: true });
			expect(getDialogState()).toEqual({ kind: "none" });
		});

		it("restores valid selection and prunes rows no longer returned by the provider", async () => {
			const { active, api, run } = setup({
				active: tab({
					selectedKeys: ["logs/report.txt", "logs/missing.txt"],
					selectedRowIds: ["object:logs/report.txt", "object:logs/missing.txt"],
				}),
			});

			await run();

			expect(api.updateTab).toHaveBeenCalledWith({
				...active,
				loaded: true,
				selectedKeys: ["logs/report.txt"],
				selectedRowIds: ["object:logs/report.txt"],
			});
		});

		it("exits after refreshing page state when the request is superseded before persistence", async () => {
			const { api, next, run } = setup();
			const subscription = objectPageStore.subscribe(() => {
				if (!getObjectPage().loading) {
					subscription.unsubscribe();
					invalidatePageListRequest();
				}
			});
			onTestFinished(() => subscription.unsubscribe());

			await run();

			expect(getObjectPage()).toMatchObject({
				rows: [{ key: "logs/report.txt" }],
				loading: false,
				status: "End of prefix.",
				fullyLoaded: true,
			});
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getRendererSnapshot()).toBe(next);
			expect(pageListRequest()).toBeUndefined();
		});
	});

	describe("failed loads", () => {
		it("falls back to refresh-to-load and opens region adoption dialogs on list failure", async () => {
			const { active, run } = setup({ listPrefix: failingList(regionError) });

			await run();

			const dialog = getDialogState();
			expect(dialog).toEqual({
				kind: "region-mismatch",
				connectionId,
				bucket: "example-backups",
				currentRegion: "us-east-1",
				correctRegion: "eu-west-1",
				retryTab: active,
			});
			expect(dialog).toHaveProperty("retryTab", active);
			expect(dialog).not.toHaveProperty("objectPageStatus");
			expect(getObjectPage()).toMatchObject({ loading: false, status: "Refresh to load." });
			expect(pageListRequest()).toBeUndefined();
		});

		it("uses remembered bucket regions when building startup region mismatch dialogs", async () => {
			const { active, run } = setup({
				active: tab({ bucket: "archive-bucket" }),
				connection: { bucketRegions: { "archive-bucket": "us-west-1" } },
				listPrefix: failingList(regionError),
			});

			await run();

			expect(getDialogState()).toEqual({
				kind: "region-mismatch",
				connectionId,
				bucket: "archive-bucket",
				currentRegion: "us-west-1",
				correctRegion: "eu-west-1",
				retryTab: active,
			});
		});

		it.each<{
			reason: string;
			active?: BrowseTabState;
			connection?: Partial<ConnectionMetadata>;
			error?: unknown;
		}>([
			{ reason: "the error is not a region mismatch", error: { ...regionError, category: "network" } },
			{ reason: "the detected region is blank", error: { ...regionError, correctRegion: "   " } },
			{
				reason: "the tab connection is unknown",
				active: tab({ connectionId: "missing-connection" as ConnectionId }),
			},
			{
				reason: "the remembered bucket region already matches",
				connection: { bucketRegions: { "example-backups": "eu-west-1" } },
			},
			{ reason: "the provider ignores regions", connection: { provider: "cloudflare-r2", region: "auto" } },
			{
				reason: "the provider is region-agnostic minio",
				connection: { provider: "minio", region: "us-east-1" },
			},
		])("suppresses startup region mismatch dialogs when $reason", async ({ active, connection, error }) => {
			const { run } = setup({ active, connection, listPrefix: failingList(error ?? regionError) });

			await run();

			expect(getDialogState()).toEqual({ kind: "none" });
		});

		it("keeps the rows already on the page when falling back to refresh-to-load", async () => {
			const page = loadingObjectPage();
			const { run } = setup({ listPrefix: failingList(new Error("Provider failed.")), page });

			await run();

			expect(getObjectPage()).toEqual({ ...page, loading: false, status: "Refresh to load." });
		});
	});

	describe("guards shared by list successes and failures", () => {
		const outcomes = [
			{ outcome: "successes", listError: undefined },
			{ outcome: "failures", listError: regionError },
		];

		it.each(outcomes)(
			"exits quietly for superseded list $outcome while finishing the request",
			async ({ listError }) => {
				const { listPrefix, settle } = pendingList();
				const { api, next, start } = setup({ listPrefix });

				await start();
				const newerRequest = beginPageListRequest("refresh");
				settle(listError);
				await nextTick();

				expect(getObjectPage().status).toBe("Loading prefix.");
				expect(api.updateTab).not.toHaveBeenCalled();
				expect(getDialogState()).toEqual({ kind: "none" });
				expect(getRendererSnapshot()).toBe(next);
				expect(isCurrentPageListRequest(newerRequest)).toBe(true);
			},
		);

		it.each(outcomes)("records stale status for list $outcome after the active tab changed", async ({ listError }) => {
			const page = loadingObjectPage();
			const { listPrefix, settle } = pendingList();
			const { api, start } = setup({ listPrefix, page });
			const switched = snapshot({ activeTab: otherTab() });

			await start();
			setRendererSnapshot(switched);
			settle(listError);
			await nextTick();

			expect(getObjectPage()).toEqual({ ...page, loading: false, status: STALE_ACTIVATION_STATUS });
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getDialogState()).toEqual({ kind: "none" });
			expect(getRendererSnapshot()).toBe(switched);
			expect(pageListRequest()).toBeUndefined();
		});

		it.each([
			{ outcome: "successes", listError: undefined },
			{ outcome: "failures", listError: new Error("Provider aborted.") },
		])("preserves cancellation state for canceled list $outcome", async ({ listError }) => {
			const { listPrefix, settle } = pendingList();
			const { api, next, start } = setup({ listPrefix });

			await start();
			cancelPageListRequest();
			settle(listError);
			await nextTick();

			expect(getObjectPage()).toMatchObject({ rows: [], loading: false, status: "Prefix load canceled." });
			expect(api.updateTab).not.toHaveBeenCalled();
			expect(getDialogState()).toEqual({ kind: "none" });
			expect(getRendererSnapshot()).toBe(next);
			expect(pageListRequest()).toBeUndefined();
		});
	});

	describe("tab persistence", () => {
		it("surfaces startup tab persistence failures without applying state", async () => {
			const { next, run } = setup({
				updateTab: vi.fn<UpdateTab>(async () => {
					throw new Error("State store unavailable.");
				}),
			});

			await run();

			expect(getObjectPage()).toMatchObject({
				loading: false,
				status: "Prefix state update failed: State store unavailable.",
			});
			expect(getRendererSnapshot()).toBe(next);
			expect(pageListRequest()).toBeUndefined();
		});

		it("records stale status when the active tab changed after persistence", async () => {
			const switched = snapshot({ activeTab: otherTab() });
			const { api, run } = setup({
				updateTab: vi.fn<UpdateTab>(async (persistedTab) => {
					setRendererSnapshot(switched);
					return makeState(persistedTab);
				}),
			});

			await run();

			expect(api.updateTab).toHaveBeenCalledOnce();
			expect(getObjectPage().status).toBe(STALE_ACTIVATION_STATUS);
			expect(getRendererSnapshot()).toBe(switched);
			expect(pageListRequest()).toBeUndefined();
		});

		it("records stale status when persisted tab state no longer matches the startup source", async () => {
			const { api, next, run } = setup({
				updateTab: vi.fn<UpdateTab>(async () => makeState(otherTab())),
			});

			await run();

			expect(api.updateTab).toHaveBeenCalledOnce();
			expect(getObjectPage().status).toBe(STALE_ACTIVATION_STATUS);
			expect(getRendererSnapshot()).toBe(next);
			expect(pageListRequest()).toBeUndefined();
		});

		it.each([
			{
				settlement: "resolves",
				settle: (persistence: PromiseWithResolvers<AppState>, active: BrowseTabState) =>
					persistence.resolve(makeState({ ...active, loaded: true })),
			},
			{
				settlement: "rejects",
				settle: (persistence: PromiseWithResolvers<AppState>) =>
					persistence.reject(new Error("State store unavailable.")),
			},
		])("preserves cancellation state when canceled persistence $settlement", async ({ settle }) => {
			const persistence = Promise.withResolvers<AppState>();
			const { active, api, next, start } = setup({
				updateTab: vi.fn<UpdateTab>(() => persistence.promise),
			});

			await start();
			await vi.waitFor(() => expect(api.updateTab).toHaveBeenCalledOnce());
			cancelPageListRequest();
			settle(persistence, active);
			await nextTick();

			expect(getObjectPage()).toMatchObject({
				rows: [{ key: "logs/report.txt" }],
				loading: false,
				status: "Refresh canceled.",
			});
			expect(getRendererSnapshot()).toBe(next);
			expect(pageListRequest()).toBeUndefined();
		});
	});
});

describe("loadInitialSnapshot", () => {
	it("drops a snapshot requested before the app session was reset", async () => {
		const staleRequest = Promise.withResolvers<RendererSnapshot>();
		const current = makeSnapshot(makeState({ connectionId: undefined, bucket: undefined, prefix: "current/" }));
		installMockApi(undefined, {
			snapshot: vi
				.fn<BuckyApi["snapshot"]>()
				.mockImplementationOnce(() => staleRequest.promise)
				.mockResolvedValueOnce(current),
		});

		const staleLoad = loadInitialSnapshot();
		resetAppSession();
		await loadInitialSnapshot();
		expect(getRendererSnapshot()).toBe(current);

		staleRequest.resolve(makeSnapshot(makeState({ connectionId: undefined, bucket: undefined })));
		await staleLoad;

		expect(getRendererSnapshot()).toBe(current);
	});
});
