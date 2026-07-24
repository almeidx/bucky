import type { RefObject } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { objectRowElementId } from "./objectTableRowPresentationModel.js";
import { useObjectTableModel, type ObjectTableModel } from "./useObjectTableModel.js";
import {
  useObjectTableVirtualizer,
  type ObjectTableFocusedVirtualizerModel,
} from "./useObjectTableVirtualizer.js";

interface ObjectTableRenderModelOptions {
  activeRowElementId?: string;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  rows: ObjectRow[];
}

export interface ObjectTableRenderModel extends ObjectTableModel {
  virtualizer: ObjectTableFocusedVirtualizerModel;
}

export function useObjectTableRenderModel({
  activeRowElementId,
  focusedTableRef,
  rows,
}: ObjectTableRenderModelOptions): ObjectTableRenderModel {
  const tableModel = useObjectTableModel({ rows });
  const activeRowIndex = activeRowElementId
    ? tableModel.tableRows.findIndex(
        (tableRow) => objectRowElementId(tableRow.original.id) === activeRowElementId,
      )
    : undefined;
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
