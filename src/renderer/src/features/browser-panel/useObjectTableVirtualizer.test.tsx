/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../shared/types.js";
import {
	objectRowElementId,
	objectTableCellElementId,
} from "../listing/object-table/objectTableRowPresentationModel.js";
import { ObjectTable } from "./ObjectTable.js";

interface VirtualItemProbe {
	end: number;
	index: number;
	start: number;
}

const scrollToIndexMock = vi.hoisted(() => vi.fn<(index: number, options: { align: "auto" }) => void>());
const virtualItemsMock = vi.hoisted(() => ({
	rows: [] as VirtualItemProbe[],
	totalSize: 0,
}));

// happy-dom has no layout, so the virtualizer never measures anything; the window it reports is scripted here.
vi.mock("@tanstack/react-virtual", () => ({
	useVirtualizer: () => ({
		getTotalSize: () => virtualItemsMock.totalSize,
		getVirtualItems: () => virtualItemsMock.rows,
		measureElement: () => {},
		scrollToIndex: scrollToIndexMock,
	}),
}));

afterEach(() => {
	scrollToIndexMock.mockClear();
	virtualItemsMock.rows = [];
	virtualItemsMock.totalSize = 0;
});

describe("object table virtualization", () => {
	it("renders every row when nothing has been measured yet", () => {
		render(<Table rows={objectRows(3)} />);

		expect(renderedRowNames()).toEqual(["row-0.log", "row-1.log", "row-2.log"]);
		expect(spacerHeights()).toEqual([]);
	});

	it("renders only the measured window between spacers for the rows around it", () => {
		virtualItemsMock.rows = [
			{ end: 102, index: 2, start: 68 },
			{ end: 136, index: 3, start: 102 },
		];
		virtualItemsMock.totalSize = 340;

		render(<Table rows={objectRows(10)} />);

		expect(renderedRowNames()).toEqual(["row-2.log", "row-3.log"]);
		expect(spacerHeights()).toEqual(["68px", "204px"]);
	});

	it("omits the bottom spacer when a measured row extends beyond the total size", () => {
		virtualItemsMock.rows = [{ end: 120, index: 2, start: 86 }];
		virtualItemsMock.totalSize = 100;

		render(<Table rows={objectRows(10)} />);

		expect(spacerHeights()).toEqual(["86px"]);
	});

	it("scrolls the keyboard navigation row into view once", () => {
		const rows = objectRows(5);
		const { rerender } = render(<Table navigationRowId={rows[4]!.id} rows={rows} />);

		expect(scrollToIndexMock).toHaveBeenCalledExactlyOnceWith(4, { align: "auto" });

		rerender(<Table navigationRowId={rows[4]!.id} rows={rows} />);

		expect(scrollToIndexMock).toHaveBeenCalledOnce();
	});

	it.each([
		{ name: "no navigation row", navigationRowId: undefined },
		{ name: "a navigation row that is not listed", navigationRowId: "object:missing.log" },
	])("does not scroll for $name", ({ navigationRowId }) => {
		render(<Table navigationRowId={navigationRowId} rows={objectRows(2)} />);

		expect(scrollToIndexMock).not.toHaveBeenCalled();
	});

	it("exposes no stale active descendant while virtualization mounts the navigation row", async () => {
		const rows = objectRows(2);
		const lastRowElementId = objectRowElementId(rows[1]!.id);
		virtualItemsMock.rows = [{ end: 34, index: 0, start: 0 }];
		virtualItemsMock.totalSize = 68;
		const { rerender } = render(<Table navigationRowId={rows[1]!.id} rows={rows} />);
		const grid = screen.getByRole("grid", { name: "Object list" });
		fireEvent.focus(grid);

		expect(grid).not.toHaveAttribute("aria-activedescendant");
		expect(screen.getByRole("rowheader", { name: "row-0.log" })).not.toHaveAttribute("data-active-cell");

		virtualItemsMock.rows = [{ end: 68, index: 1, start: 34 }];
		rerender(<Table navigationRowId={rows[1]!.id} rows={rows} />);

		const lastCellId = objectTableCellElementId(lastRowElementId, 1);
		await waitFor(() => expect(grid).toHaveAttribute("aria-activedescendant", lastCellId));
		expect(document.getElementById(lastCellId)).toHaveAttribute("data-active-cell", "true");
	});

	it("moves the active cell across the columns the layout shows, skipping hidden ones", async () => {
		const rows = objectRows(1);
		const rowElementId = objectRowElementId(rows[0]!.id);
		render(<Table navigationRowId={rows[0]!.id} rows={rows} />);
		const grid = screen.getByRole("grid", { name: "Object list" });
		for (const columnIndex of [2, 3]) {
			document.getElementById(objectTableCellElementId(rowElementId, columnIndex))!.style.display = "none";
		}
		fireEvent.focus(grid);
		const activeColumn = (columnIndex: number) =>
			waitFor(() =>
				expect(grid).toHaveAttribute("aria-activedescendant", objectTableCellElementId(rowElementId, columnIndex)),
			);

		await activeColumn(1);
		fireEvent.keyDown(grid, { key: "ArrowRight" });
		await activeColumn(4);
		fireEvent.keyDown(grid, { key: "ArrowRight" });
		fireEvent.keyDown(grid, { key: "ArrowLeft" });
		await activeColumn(1);
		fireEvent.keyDown(grid, { key: "ArrowLeft" });
		fireEvent.keyDown(grid, { key: "ArrowRight" });
		await activeColumn(4);
	});
});

function Table({ navigationRowId, rows }: { navigationRowId?: string; rows: ObjectRow[] }): ReactElement {
	return (
		<ObjectTable
			activeRowElementId={navigationRowId ? objectRowElementId(navigationRowId) : undefined}
			canRefreshEmptyState={false}
			emptyRefreshLabel="Retry refresh"
			emptyState={{ description: "End of prefix.", kind: "prefix" }}
			loading={false}
			navigationRowId={navigationRowId}
			rows={rows}
			selectedRowIds={new Set()}
			onRefresh={() => {}}
		/>
	);
}

function renderedRowNames(): (string | null)[] {
	return screen.getAllByRole("rowheader").map((header) => header.textContent);
}

function spacerHeights(): string[] {
	return screen.queryAllByLabelText("Virtual scroll spacer").map((spacer) => spacer.style.height);
}

function objectRows(count: number): ObjectRow[] {
	return Array.from({ length: count }, (_row, index) => ({
		displayName: `row-${index}.log`,
		id: `object:row-${index}.log`,
		key: `row-${index}.log`,
		type: "object" as const,
	}));
}
