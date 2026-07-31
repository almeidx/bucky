import { useMemo, type RefObject } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { useObjectTableModel, type ObjectTableModel } from "./useObjectTableModel.js";
import {
  useObjectTableVirtualizer,
  type ObjectTableFocusedVirtualizerModel,
} from "./useObjectTableVirtualizer.js";

interface ObjectTableRenderModelOptions {
  focusedRowId?: string;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  rows: ObjectRow[];
}

export interface ObjectTableRenderModel extends ObjectTableModel {
  virtualizer: ObjectTableFocusedVirtualizerModel;
}

export function useObjectTableRenderModel({
  focusedRowId,
  focusedTableRef,
  rows,
}: ObjectTableRenderModelOptions): ObjectTableRenderModel {
  const tableModel = useObjectTableModel({ rows });
  const activeRowIndex = useMemo(
    () => (focusedRowId ? indexOfTableRow(tableModel.tableRows, focusedRowId) : undefined),
    [tableModel.tableRows, focusedRowId],
  );
  const virtualizer = useObjectTableVirtualizer({
    activeRowIndex,
    focusedTableRef,
    tableRows: tableModel.tableRows,
  });

  return {
    ...tableModel,
    virtualizer,
  };
}

function indexOfTableRow(tableRows: ObjectTableModel["tableRows"], focusedRowId: string): number {
  return tableRows.findIndex((tableRow) => tableRow.original.id === focusedRowId);
}
