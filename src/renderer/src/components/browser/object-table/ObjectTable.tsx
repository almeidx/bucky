import { type Column, type ColumnDef, type HeaderGroup, type Row, useTable } from "@tanstack/react-table";
import { type ReactElement, useMemo } from "react";
import { formatBytes } from "../../../../../shared/modelFormatting.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import { formatTimestamp } from "../../../formatters/objectDetailFormatters.js";
import { formatRowTypeForDisplay } from "../../../formatters/objectRowFormatters.js";
import type { BrowserEmptyStateModel } from "../shell/useBrowserViewModel.js";
import {
	createObjectTableColumnMeta,
	OBJECT_TABLE_FEATURES,
	type ObjectTableFeatures,
} from "./objectTableColumnMetadata.js";
import { ObjectTableEmptyState } from "./ObjectTableEmptyState.js";
import { ObjectTableGrid } from "./ObjectTableGrid.js";
import {
	OBJECT_TABLE_SORT_COLUMNS,
	OBJECT_TABLE_SORT_LABELS,
	type ObjectTableSortColumn,
	type ObjectTableSortState,
} from "./objectTableTypes.js";
import { type ObjectTableFocusedVirtualizerModel, useObjectTableVirtualizer } from "./useObjectTableVirtualizer.js";

// TRANSITIONAL(untangle): components/workspace/workspaceFlowTestActions.ts still imports this type from here.
export type { ObjectTableSortColumn } from "./objectTableTypes.js";

export interface ObjectTableProps {
	activeRowElementId?: string;
	canRefreshEmptyState: boolean;
	emptyState: BrowserEmptyStateModel;
	emptyRefreshLabel: string;
	loading: boolean;
	navigationRowId?: string;
	rows: ObjectRow[];
	selectedRowIds: ReadonlySet<string>;
	sort?: ObjectTableSortState;
	/** Refreshes the listing from the empty state; the panel owns it because it restores grid focus afterwards. */
	onRefresh: () => void;
}

export function ObjectTable({
	activeRowElementId,
	canRefreshEmptyState,
	emptyState,
	emptyRefreshLabel,
	loading,
	navigationRowId,
	rows,
	selectedRowIds,
	sort,
	onRefresh,
}: ObjectTableProps): ReactElement {
	const { headerGroups, leafColumns, tableRows, virtualizer } = useObjectTableRenderModel({ navigationRowId, rows });

	return (
		<ObjectTableGrid
			activeRowElementId={activeRowElementId}
			activeRowRendered={virtualizer.activeRowRendered}
			emptyState={
				rows.length === 0 ? (
					<ObjectTableEmptyState
						canRefreshEmptyState={canRefreshEmptyState}
						emptyState={emptyState}
						emptyRefreshLabel={emptyRefreshLabel}
						loading={loading}
						onRefresh={onRefresh}
					/>
				) : undefined
			}
			headerGroups={headerGroups}
			leafColumns={leafColumns}
			loading={loading}
			selectedRowIds={selectedRowIds}
			sort={sort}
			tableRows={tableRows}
			virtualizer={virtualizer}
		/>
	);
}

interface ObjectTableRenderModelOptions {
	navigationRowId?: string;
	rows: ObjectRow[];
}

export interface ObjectTableRenderModel extends ObjectTableModel {
	virtualizer: ObjectTableFocusedVirtualizerModel;
}

export function useObjectTableRenderModel({
	navigationRowId,
	rows,
}: ObjectTableRenderModelOptions): ObjectTableRenderModel {
	const tableModel = useObjectTableModel({ rows });
	const activeRowIndex = useMemo(
		() => (navigationRowId ? indexOfTableRow(tableModel.tableRows, navigationRowId) : undefined),
		[tableModel.tableRows, navigationRowId],
	);
	const virtualizer = useObjectTableVirtualizer({ activeRowIndex, tableRows: tableModel.tableRows });

	return {
		...tableModel,
		virtualizer,
	};
}

function indexOfTableRow(tableRows: ObjectTableModel["tableRows"], navigationRowId: string): number {
	return tableRows.findIndex((tableRow) => tableRow.original.id === navigationRowId);
}

interface ObjectTableModelOptions {
	rows: ObjectRow[];
}

export interface ObjectTableModel {
	headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
	leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
	tableRows: Row<ObjectTableFeatures, ObjectRow>[];
}

export function useObjectTableModel({ rows }: ObjectTableModelOptions): ObjectTableModel {
	const table = useTable({
		columns: OBJECT_TABLE_COLUMNS,
		data: rows,
		features: OBJECT_TABLE_FEATURES,
		getRowId: (row) => row.id,
	});

	// Columns are never hidden, so the core all-columns accessors match the
	// v8 visible-columns behavior without registering columnVisibilityFeature.
	return {
		headerGroups: table.getHeaderGroups(),
		leafColumns: table.getAllLeafColumns(),
		tableRows: table.getRowModel().rows,
	};
}

export const OBJECT_TABLE_COLUMNS: ColumnDef<ObjectTableFeatures, ObjectRow>[] = OBJECT_TABLE_SORT_COLUMNS.map(
	(column, index) => ({
		id: column,
		accessorFn: (row) => objectTableColumnAccessorValue(row, column),
		cell: ({ row }) => objectTableColumnDisplayValue(row.original, column),
		header: OBJECT_TABLE_SORT_LABELS[column],
		meta: {
			objectTable: createObjectTableColumnMeta(column, index),
		},
	}),
);

export function objectTableColumnDisplayValue(row: ObjectRow, column: ObjectTableSortColumn): string {
	if (column === "name") {
		return row.displayName;
	}
	if (column === "type") {
		return formatRowTypeForDisplay(row);
	}
	if (column === "size") {
		return formatBytes(row.size);
	}
	return formatTimestamp(row.lastModified);
}

export function objectTableColumnAccessorValue(
	row: ObjectRow,
	column: ObjectTableSortColumn,
): number | string | undefined {
	if (column === "name") {
		return row.displayName;
	}
	if (column === "type") {
		return formatRowTypeForDisplay(row);
	}
	return row[column];
}
