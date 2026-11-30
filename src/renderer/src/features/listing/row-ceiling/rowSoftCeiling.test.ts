/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { DialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { getRendererRowSoftCeiling, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	confirmRowSoftCeiling,
	isRowSoftCeilingReached,
	openRowSoftCeilingDialog,
	rowCeilingDialogFormValues,
	rowCeilingDialogWithFormValues,
	rowSoftCeilingConfirmValue,
	rowSoftCeilingDialogState,
	rowSoftCeilingSaveFailureStatus,
	rowSoftCeilingSavedStatus,
} from "./rowSoftCeiling.js";

const truncatedPage: ObjectPageState = {
	rows: [],
	continuationMessage: "Row limit reached.",
	continuationStatus: "row-ceiling",
	isTruncated: true,
	loading: false,
	status: "Ready.",
	fullyLoaded: false,
};

/** Opens `dialog` in an app whose configured row limit is `rowSoftCeiling`. */
function openDialog(dialog: DialogState, rowSoftCeiling: number, api: Partial<BuckyApi> = {}): BuckyApi {
	const snapshot = makeSnapshot(makeState());
	snapshot.config.rowSoftCeiling = rowSoftCeiling;
	setRendererSnapshot(snapshot);
	setObjectPage(truncatedPage);
	setDialog(dialog);
	return installMockApi(snapshot, api);
}

function rowCeilingDialog(
	overrides: Partial<Extract<DialogState, { kind: "row-ceiling" }>> = {},
): Extract<DialogState, { kind: "row-ceiling" }> {
	return {
		kind: "row-ceiling",
		loadedCount: 10_000,
		ceiling: 10_000,
		nextCeiling: 20_000,
		...overrides,
	};
}

describe("row soft ceiling", () => {
	it("detects and opens row soft-ceiling dialogs against the configured row limit", () => {
		openDialog({ kind: "none" }, 5_000);

		expect(isRowSoftCeilingReached(5_000, true)).toBe(true);
		expect(isRowSoftCeilingReached(4_999, true)).toBe(false);
		expect(isRowSoftCeilingReached(5_000, false)).toBe(false);

		openRowSoftCeilingDialog(5_000);

		expect(getDialogState()).toEqual({
			kind: "row-ceiling",
			loadedCount: 5_000,
			ceiling: 5_000,
			nextCeiling: 10_000,
		});
	});

	it("prefers an explicit ceiling over the configured row limit", () => {
		openDialog({ kind: "none" }, 5_000);

		expect(isRowSoftCeilingReached(5_000, true, 6_000)).toBe(false);

		openRowSoftCeilingDialog(5_000, 6_000);

		expect(getDialogState()).toEqual({
			kind: "row-ceiling",
			loadedCount: 5_000,
			ceiling: 6_000,
			nextCeiling: 12_000,
		});
	});

	it("treats the row limit as unreached and starts from the loaded count before a snapshot is known", () => {
		expect(isRowSoftCeilingReached(5_000, true)).toBe(false);

		openRowSoftCeilingDialog(5_000);

		expect(getDialogState()).toEqual({
			kind: "row-ceiling",
			loadedCount: 5_000,
			ceiling: 5_000,
			nextCeiling: 10_000,
		});
	});

	it.each([
		{ name: "non-row-ceiling", dialog: { kind: "none" } satisfies DialogState },
		{ name: "invalid", dialog: rowCeilingDialog({ nextCeiling: 10_000 }) },
	])("ignores $name confirmations", async ({ dialog }) => {
		const api = openDialog(dialog, 10_000);

		await confirmRowSoftCeiling();

		expect(api.setRowSoftCeiling).not.toHaveBeenCalled();
		expect(getDialogState()).toBe(dialog);
		expect(getObjectPage()).toBe(truncatedPage);
	});

	it("floors valid confirmations, applies snapshots, closes dialogs, and writes success status", async () => {
		const api = openDialog(rowCeilingDialog({ nextCeiling: 20_000.8 }), 10_000);

		await confirmRowSoftCeiling();

		expect(api.setRowSoftCeiling).toHaveBeenCalledWith(20_000);
		expect(getRendererRowSoftCeiling()).toBe(20_000);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual({
			...truncatedPage,
			continuationMessage: undefined,
			continuationStatus: undefined,
			status: "Row limit set to 20,000 rows.",
		});
	});

	it("clears a previous save failure while the next save is pending", async () => {
		const pending = Promise.withResolvers<Awaited<ReturnType<BuckyApi["setRowSoftCeiling"]>>>();
		const dialog = rowCeilingDialog({ error: "Couldn’t save the row limit: Config store unavailable." });
		openDialog(dialog, 10_000, {
			setRowSoftCeiling: vi.fn<BuckyApi["setRowSoftCeiling"]>(() => pending.promise),
		});

		const confirmation = confirmRowSoftCeiling();

		expect(getDialogState()).toEqual({ ...dialog, error: undefined });
		pending.reject(new Error("Config store unavailable."));
		await confirmation;
	});

	it("keeps persistence failures in the active dialog", async () => {
		const dialog = rowCeilingDialog({ nextCeiling: 20_000 });
		openDialog(dialog, 10_000, {
			setRowSoftCeiling: vi.fn<BuckyApi["setRowSoftCeiling"]>(async () => {
				throw new Error("Config store unavailable.");
			}),
		});

		await confirmRowSoftCeiling();

		expect(getRendererRowSoftCeiling()).toBe(10_000);
		expect(getDialogState()).toEqual({
			...dialog,
			error: "Couldn’t save the row limit: Config store unavailable.",
		});
		expect(getObjectPage()).toBe(truncatedPage);
	});
});

describe("row soft ceiling state", () => {
	it("detects reached soft ceilings only for truncated pages at the boundary", () => {
		expect(isRowSoftCeilingReached(10, true, 10)).toBe(true);
		expect(isRowSoftCeilingReached(11, true, 10)).toBe(true);
		expect(isRowSoftCeilingReached(9, true, 10)).toBe(false);
		expect(isRowSoftCeilingReached(10, false, 10)).toBe(false);
		expect(isRowSoftCeilingReached(10, true, Number.POSITIVE_INFINITY)).toBe(false);
	});

	it("builds suggested row soft-ceiling dialogs", () => {
		expect(rowSoftCeilingDialogState(2_000, 3_000)).toEqual({
			kind: "row-ceiling",
			loadedCount: 2_000,
			ceiling: 3_000,
			nextCeiling: 6_000,
		});
		expect(rowSoftCeilingDialogState(10_000, 2_000)).toEqual({
			kind: "row-ceiling",
			loadedCount: 10_000,
			ceiling: 2_000,
			nextCeiling: 11_000,
		});
	});

	it("normalizes confirm values only for valid row-ceiling dialogs", () => {
		expect(
			rowSoftCeilingConfirmValue({
				kind: "row-ceiling",
				loadedCount: 10_000,
				ceiling: 10_000,
				nextCeiling: 20_000.8,
			}),
		).toBe(20_000);
		expect(rowSoftCeilingConfirmValue({ kind: "none" })).toBeUndefined();
		expect(rowSoftCeilingConfirmValue(rowCeilingDialog({ nextCeiling: 9_999 }))).toBeUndefined();
		expect(rowSoftCeilingConfirmValue(rowCeilingDialog({ nextCeiling: 10_000 }))).toBeUndefined();
		expect(rowSoftCeilingConfirmValue(rowCeilingDialog({ nextCeiling: Number.NaN }))).toBeUndefined();
	});

	it("builds persistence status copy", () => {
		expect(rowSoftCeilingSaveFailureStatus(new Error("Config store unavailable."))).toBe(
			"Couldn’t save the row limit: Config store unavailable.",
		);
		expect(rowSoftCeilingSavedStatus(20_000)).toBe("Row limit set to 20,000 rows.");
	});

	it("projects row-ceiling dialog fields to and from form values", () => {
		expect(rowCeilingDialogFormValues(rowCeilingDialog({ nextCeiling: 20_000 }))).toEqual({
			nextCeiling: 20_000,
		});
		expect(rowCeilingDialogWithFormValues(rowCeilingDialog(), { nextCeiling: 25_000 })).toMatchObject({
			nextCeiling: 25_000,
		});
	});
});
