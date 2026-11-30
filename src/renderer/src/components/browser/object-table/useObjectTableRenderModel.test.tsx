/* @vitest-environment happy-dom */
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectTableRef } from "../../../app/focusTargets.js";
import { useObjectTableRenderModel } from "./ObjectTable.js";

interface VirtualizerOptionsProbe {
	count: number;
	getItemKey: (index: number) => string | number;
	getScrollElement: () => HTMLDivElement | null;
}

interface VirtualizerProbe {
	getTotalSize: () => number;
	getVirtualItems: () => [];
	measureElement: (element: HTMLTableRowElement | null) => void;
	options: VirtualizerOptionsProbe;
	scrollToIndex: (index: number, options: { align: "auto" }) => void;
}

const scrollToIndexMock = vi.hoisted(() => vi.fn<(index: number, options: { align: "auto" }) => void>());
const useVirtualizerMock = vi.hoisted(() =>
	vi.fn<(options: VirtualizerOptionsProbe) => VirtualizerProbe>((options) => ({
		getTotalSize: () => 0,
		getVirtualItems: () => [],
		measureElement: vi.fn<(element: HTMLTableRowElement | null) => void>(),
		options,
		scrollToIndex: scrollToIndexMock,
	})),
);

vi.mock("@tanstack/react-virtual", () => ({
	useVirtualizer: useVirtualizerMock,
}));

describe("useObjectTableRenderModel", () => {
	beforeEach(() => {
		objectTableRef.current = document.createElement("div");
	});

	afterEach(() => {
		objectTableRef.current = null;
		scrollToIndexMock.mockClear();
		useVirtualizerMock.mockClear();
	});

	it("combines TanStack Table rows with TanStack Virtual layout state", () => {
		let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

		render(
			<ObjectTableRenderModelProbe
				navigationRowId="prefix:logs/"
				rows={[objectRow("object:logs/app.log", "app.log"), objectRow("prefix:logs/", "logs/")]}
				onModel={(nextModel) => {
					model = nextModel;
				}}
			/>,
		);

		expect(model?.tableRows.map((row) => row.id)).toEqual(["object:logs/app.log", "prefix:logs/"]);
		expect(model?.leafColumns.map((column) => column.id)).toEqual(["name", "type", "size", "lastModified"]);
		expect(model?.virtualizer).toMatchObject({
			activeRowRendered: true,
			bottomPadding: 0,
			topPadding: 0,
			virtualized: false,
			virtualRowsToRender: [{ index: 0 }, { index: 1 }],
		});

		expect(useVirtualizerMock).toHaveBeenCalledOnce();
		const options = useVirtualizerMock.mock.calls[0]![0];
		expect(options.count).toBe(2);
		expect(options.getItemKey(0)).toBe("object:logs/app.log");
		expect(options.getScrollElement()).toBe(objectTableRef.current);
		expect(scrollToIndexMock).toHaveBeenCalledWith(1, { align: "auto" });
	});

	it("does not scroll without a focused row", () => {
		let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

		render(
			<ObjectTableRenderModelProbe
				rows={[objectRow("object:logs/app.log", "app.log")]}
				onModel={(nextModel) => {
					model = nextModel;
				}}
			/>,
		);

		expect(model?.virtualizer.activeRowRendered).toBe(false);
		expect(scrollToIndexMock).not.toHaveBeenCalled();
	});

	it("does not scroll when the focused row is missing", () => {
		let model: ReturnType<typeof useObjectTableRenderModel> | undefined;

		render(
			<ObjectTableRenderModelProbe
				navigationRowId="object:logs/missing.log"
				rows={[objectRow("object:logs/app.log", "app.log")]}
				onModel={(nextModel) => {
					model = nextModel;
				}}
			/>,
		);

		expect(model?.virtualizer.activeRowRendered).toBe(false);
		expect(scrollToIndexMock).not.toHaveBeenCalled();
	});
});

function ObjectTableRenderModelProbe({
	navigationRowId,
	onModel,
	rows,
}: {
	navigationRowId?: string;
	onModel: (model: ReturnType<typeof useObjectTableRenderModel>) => void;
	rows: ObjectRow[];
}): ReactElement | null {
	onModel(useObjectTableRenderModel({ navigationRowId, rows }));
	return null;
}

function objectRow(id: string, displayName: string): ObjectRow {
	return {
		id,
		type: id.startsWith("prefix:") ? "prefix" : "object",
		key: displayName,
		displayName,
	};
}
