/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- The native table is the single-tab-stop WAI-ARIA grid container. */
import type { Column, HeaderGroup, Row } from "@tanstack/react-table";
import type { ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactElement, RefObject } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableBody } from "./ObjectTableBody.js";
import { ObjectTableColGroup } from "./ObjectTableColGroup.js";
import { ObjectTableSemanticHeader } from "./ObjectTableSemanticHeader.js";
import type { ObjectTableSortState } from "./objectTableTypes.js";
import type { ObjectTableVirtualizerModel } from "./useObjectTableVirtualizer.js";

export interface ObjectTableGridTableProps {
  activeCellElementId?: string;
  activeRowElementId?: string;
  columnCount: number;
  gridRef?: RefObject<HTMLTableElement | null>;
  headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
  leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
  loading?: boolean;
  selectedRowIds: ReadonlySet<string>;
  sort?: ObjectTableSortState;
  tableRows: Row<ObjectTableFeatures, ObjectRow>[];
  virtualizer: ObjectTableVirtualizerModel;
  onBlur?(event: FocusEvent<HTMLTableElement>): void;
  onFocus?(event: FocusEvent<HTMLTableElement>): void;
  onKeyDown?(event: KeyboardEvent<HTMLTableElement>): void;
  onOpenRow(row: ObjectRow): void;
  onRowAuxClick(row: ObjectRow, event: MouseEvent<HTMLTableRowElement>): void;
  onRowContextMenu(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
  onRowSelect(row: ObjectRow, index: number, event: MouseEvent<HTMLTableRowElement>): void;
}

export function ObjectTableGridTable({
  activeCellElementId,
  activeRowElementId,
  columnCount,
  gridRef,
  headerGroups,
  leafColumns,
  loading,
  selectedRowIds,
  sort,
  tableRows,
  virtualizer,
  onBlur,
  onFocus,
  onKeyDown,
  onOpenRow,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
}: ObjectTableGridTableProps): ReactElement {
  return (
    <table
      aria-activedescendant={activeCellElementId}
      aria-colcount={columnCount}
      aria-label="Object list"
      aria-busy={loading || undefined}
      aria-multiselectable="true"
      aria-rowcount={tableRows.length + 1}
      className="object-table-grid w-full table-fixed text-xs"
      ref={gridRef}
      role="grid"
      tabIndex={0}
      onBlur={onBlur}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
    >
      <ObjectTableColGroup leafColumns={leafColumns} />
      <ObjectTableSemanticHeader headerGroups={headerGroups} sort={sort} />
      <ObjectTableBody
        activeCellElementId={activeCellElementId}
        activeRowElementId={activeRowElementId}
        bottomPadding={virtualizer.bottomPadding}
        columnCount={columnCount}
        measureElement={virtualizer.measureElement}
        selectedRowIds={selectedRowIds}
        tableRows={tableRows}
        topPadding={virtualizer.topPadding}
        virtualized={virtualizer.virtualized}
        virtualRowsToRender={virtualizer.virtualRowsToRender}
        onOpenRow={onOpenRow}
        onRowAuxClick={onRowAuxClick}
        onRowContextMenu={onRowContextMenu}
        onRowSelect={onRowSelect}
      />
    </table>
  );
}
