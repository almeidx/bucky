/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import { resetAppSession } from "../../../state/appSession.js";
import { getObjectPage, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { getFolderSizeBatchRequest, getFolderSizePrefixRequests } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { calculateFolderSize } from "./folderSize.js";

type FolderSize = Awaited<ReturnType<BuckyApi["calculateFolderSize"]>>;

describe("calculateFolderSize", () => {
	it("stores the calculated size on the matching folder row and reports completion", async () => {
		const folder = folderRow();
		const api = seed([folder]);

		await calculateFolderSize(folder);

		expect(api.calculateFolderSize).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			prefix: "archives/",
		});
		expect(getObjectPage()).toEqual({
			rows: [{ ...folder, size: 12_345 }],
			isTruncated: false,
			loading: false,
			status: "Calculated 1 folder size.",
			fullyLoaded: true,
		});
		expect(getFolderSizePrefixRequests()).toEqual([]);
		expect(getFolderSizeBatchRequest()).toBeUndefined();
	});

	it("does not write a completed size into a different active location", async () => {
		const folder = folderRow();
		seed([folder], async () => {
			showTab("next/");
			return folderSize(12_345);
		});

		await calculateFolderSize(folder);

		expect(getObjectPage().rows).toEqual([folder]);
		expect(getObjectPage().status).toBe("Calculating folder sizes: 0 of 1 complete.");
	});

	it("ignores rows that are not folders and locations that are not showing", async () => {
		const folder = folderRow();
		const api = seed([folder]);

		await calculateFolderSize(makeObjectRow({ key: "manifest.json", prefix: "", type: "object" }));
		await calculateFolderSize(folder, { tabId, connectionId, bucket: "example-backups", prefix: "elsewhere/" });

		expect(api.calculateFolderSize).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe("End of prefix.");
	});

	it("deduplicates a batch, prevents repeat work, and reports a partial outcome", async () => {
		const first = folderRow();
		const second = makeObjectRow({ key: "backups/", prefix: "", type: "prefix" });
		const firstResult = Promise.withResolvers<FolderSize>();
		const secondResult = Promise.withResolvers<FolderSize>();
		const api = seed([first, second], (input) =>
			input.prefix === first.key ? firstResult.promise : secondResult.promise,
		);

		const pending = calculateFolderSize([first, { ...first }, second]);
		await Promise.resolve();
		expect(api.calculateFolderSize).toHaveBeenCalledTimes(2);
		expect(getObjectPage().status).toBe("Calculating folder sizes: 0 of 2 complete.");

		await calculateFolderSize([first, second]);
		expect(api.calculateFolderSize).toHaveBeenCalledTimes(2);

		firstResult.resolve({
			bucket: "example-backups",
			objectCount: 2,
			prefix: first.key,
			totalBytes: 2048,
		});
		secondResult.reject(new Error("Access denied"));
		await pending;

		expect(getObjectPage().rows).toEqual([{ ...first, size: 2048 }, second]);
		expect(getObjectPage().status).toBe("Calculated 1 of 2 folder sizes; 1 failed: Access denied");
	});

	it("reports a calculation that failed for every folder", async () => {
		const folder = folderRow();
		seed([folder], async () => {
			throw new Error("Access denied");
		});

		await calculateFolderSize(folder);

		expect(getObjectPage().rows).toEqual([folder]);
		expect(getObjectPage().status).toBe("Folder size calculation failed for 1 prefix: Access denied");
	});

	it("drops a calculation from an ended session instead of completing the next session's request", async () => {
		const folder = folderRow();
		const stale = Promise.withResolvers<FolderSize>();
		seed([folder], () => stale.promise);
		const fromEndedSession = calculateFolderSize(folder);

		resetAppSession();
		const current = Promise.withResolvers<FolderSize>();
		seed([folder], () => current.promise);
		const fromCurrentSession = calculateFolderSize(folder);

		stale.resolve(folderSize(1));
		await fromEndedSession;
		expect(getObjectPage().rows).toEqual([folder]);
		expect(getFolderSizePrefixRequests()).toHaveLength(1);

		current.resolve(folderSize(2));
		await fromCurrentSession;
		expect(getObjectPage().rows).toEqual([{ ...folder, size: 2 }]);
	});
});

/** Shows the bucket root listing `rows`, with folder sizes answered by `calculate`. */
function seed(
	rows: ObjectRow[],
	calculate: BuckyApi["calculateFolderSize"] = async () => folderSize(12_345),
): BuckyApi {
	showTab("");
	setObjectPage({ rows, isTruncated: false, loading: false, status: "End of prefix.", fullyLoaded: true });
	return installMockApi(undefined, { calculateFolderSize: vi.fn<BuckyApi["calculateFolderSize"]>(calculate) });
}

function showTab(prefix: string): void {
	setRendererSnapshot(makeSnapshot(makeState({ prefix, loaded: true })));
}

function folderSize(totalBytes: number): FolderSize {
	return { bucket: "example-backups", prefix: "archives/", objectCount: 42, totalBytes };
}

function folderRow(): ObjectRow {
	return makeObjectRow({ key: "archives/", prefix: "", type: "prefix" });
}
