/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement, RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
	getObjectTableVirtualLayout,
	useObjectTableVirtualizer,
	type ObjectTableFocusedVirtualizerModel,
	type ObjectTableVirtualizerRow,
} from "./useObjectTableVirtualizer.js";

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

vi.mock("@tanstack/react-virtual", () => ({
	useVirtualizer: () => ({
		getTotalSize: () => virtualItemsMock.totalSize,
		getVirtualItems: () => virtualItemsMock.rows,
		measureElement: () => {},
		scrollToIndex: scrollToIndexMock,
	}),
}));

describe("useObjectTableVirtualizer", () => {
	afterEach(() => {
		scrollToIndexMock.mockClear();
		virtualItemsMock.rows = [];
		virtualItemsMock.totalSize = 0;
	});

	it("scrolls logical keyboard focus into view and exposes it only while rendered", () => {
		virtualItemsMock.rows = [{ index: 2, start: 68, end: 102 }];
		virtualItemsMock.totalSize = 170;
		let model: ObjectTableFocusedVirtualizerModel | undefined;
		const rows = [tableRow("0"), tableRow("1"), tableRow("2"), tableRow("3"), tableRow("4")];
		const focusedTableRef = { current: document.createElement("div") };
		const { rerender } = render(
			<ObjectTableVirtualizerProbe
				activeRowIndex={4}
				focusedTableRef={focusedTableRef}
				tableRows={rows}
				onModel={(nextModel) => {
					model = nextModel;
				}}
			/>,
		);

		expect(scrollToIndexMock).toHaveBeenCalledWith(4, { align: "auto" });
		expect(model?.activeRowRendered).toBe(false);

		virtualItemsMock.rows = [{ index: 4, start: 136, end: 170 }];
		rerender(
			<ObjectTableVirtualizerProbe
				activeRowIndex={4}
				focusedTableRef={focusedTableRef}
				tableRows={rows}
				onModel={(nextModel) => {
					model = nextModel;
				}}
			/>,
		);

		expect(model?.activeRowRendered).toBe(true);
	});

	it("does not scroll for missing or out-of-range logical focus", () => {
		const rows = [tableRow("0")];
		const focusedTableRef = { current: document.createElement("div") };
		const { rerender } = render(<ObjectTableVirtualizerProbe focusedTableRef={focusedTableRef} tableRows={rows} />);

		expect(scrollToIndexMock).not.toHaveBeenCalled();

		rerender(<ObjectTableVirtualizerProbe activeRowIndex={-1} focusedTableRef={focusedTableRef} tableRows={rows} />);
		expect(scrollToIndexMock).not.toHaveBeenCalled();
	});
});

describe("objectTableVirtualLayout", () => {
	it("renders all table rows when jsdom has no virtual measurements", () => {
		expect(
			getObjectTableVirtualLayout({
				tableRowCount: 3,
				totalSize: 0,
				virtualRows: [],
			}),
		).toEqual({
			bottomPadding: 0,
			topPadding: 0,
			virtualized: false,
			virtualRowsToRender: [{ index: 0 }, { index: 1 }, { index: 2 }],
		});
	});

	it("derives virtual padding from the first and last measured rows", () => {
		expect(
			getObjectTableVirtualLayout({
				tableRowCount: 10,
				totalSize: 340,
				virtualRows: [
					{ end: 102, index: 2, start: 68 },
					{ end: 136, index: 3, start: 102 },
				],
			}),
		).toEqual({
			bottomPadding: 204,
			topPadding: 68,
			virtualized: true,
			virtualRowsToRender: [
				{ end: 102, index: 2, start: 68 },
				{ end: 136, index: 3, start: 102 },
			],
		});
	});

	it("clamps bottom padding when a measured row extends beyond total size", () => {
		expect(
			getObjectTableVirtualLayout({
				tableRowCount: 10,
				totalSize: 100,
				virtualRows: [{ end: 120, index: 2, start: 86 }],
			}),
		).toMatchObject({
			bottomPadding: 0,
			topPadding: 86,
			virtualized: true,
		});
	});
});

function ObjectTableVirtualizerProbe({
	activeRowIndex,
	focusedTableRef,
	onModel,
	tableRows,
}: {
	activeRowIndex?: number;
	focusedTableRef: RefObject<HTMLDivElement | null>;
	onModel?: (model: ObjectTableFocusedVirtualizerModel) => void;
	tableRows: ObjectTableVirtualizerRow[];
}): ReactElement | null {
	const model = useObjectTableVirtualizer({ activeRowIndex, focusedTableRef, tableRows });
	onModel?.(model);
	return null;
}

function tableRow(id: string): ObjectTableVirtualizerRow {
	return { id };
}
