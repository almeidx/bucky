/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState } from "../../../../../shared/types.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { requestSort, updateFilterText } from "./objectTableViewStateActions.js";

describe("requestSort", () => {
	it("updates view state directly when the current page is complete", async () => {
		const api = setup({ sort: { column: "size", direction: "asc", complete: true } }, { fullyLoaded: true });

		await requestSort("size");

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({ sort: { column: "size", direction: "desc", complete: true } }),
		);
		expect(getRendererActiveTab()?.sort).toEqual({ column: "size", direction: "desc", complete: true });
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("marks the sort incomplete while the listing is not known to be fully loaded", async () => {
		const api = setup({}, { fullyLoaded: false, isTruncated: false });

		await requestSort("lastModified");

		expect(api.updateTab).toHaveBeenCalledWith(
			expect.objectContaining({ sort: { column: "lastModified", direction: "asc", complete: false } }),
		);
	});

	it("routes truncated pages to load-all only while a bucket target is active", async () => {
		const withoutBucket = setup({ bucket: undefined }, { fullyLoaded: false, isTruncated: true });

		await requestSort("type");

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(withoutBucket.updateTab).not.toHaveBeenCalled();

		const withBucket = setup(
			{ sort: { column: "name", direction: "asc", complete: false } },
			{ fullyLoaded: false, isTruncated: true },
		);

		await requestSort("name");

		expect(getDialogState()).toMatchObject({
			kind: "load-all",
			reason: "sort",
			sort: { column: "name", direction: "desc" },
		});
		expect(withBucket.updateTab).not.toHaveBeenCalled();
	});

	it("reports a refused sort in the listing status", async () => {
		setup({}, { fullyLoaded: true }, rejectedUpdateTab());

		await requestSort("name");

		expect(getObjectPage().status).toBe("Sort update failed: disk full");
	});
});

describe("updateFilterText", () => {
	it("persists the filter text on the active tab", async () => {
		const api = setup();

		await updateFilterText("logs error");

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ filterText: "logs error" }));
		expect(getRendererActiveTab()?.filterText).toBe("logs error");
	});

	it("reports a refused filter in the listing status", async () => {
		setup({}, {}, rejectedUpdateTab());

		await updateFilterText("logs error");

		expect(getObjectPage().status).toBe("Filter update failed: disk full");
	});
});

function setup(
	tab: Partial<BrowseTabState> = {},
	page: Partial<ObjectPageState> = {},
	apiOverrides: Partial<BuckyApi> = {},
): BuckyApi {
	const snapshot = makeSnapshot(makeState({ loaded: true, ...tab }));
	setRendererSnapshot(snapshot);
	setObjectPage({ rows: [], isTruncated: false, loading: false, status: "Ready.", fullyLoaded: false, ...page });
	return installMockApi(snapshot, apiOverrides);
}

function rejectedUpdateTab(): Partial<BuckyApi> {
	return {
		updateTab: vi.fn<BuckyApi["updateTab"]>(async () => {
			throw new Error("disk full");
		}),
	};
}
