import type { RefObject } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { useObjectTableModel, type ObjectTableModel } from "./useObjectTableModel.js";
import {
  useObjectTableVirtualizer,
  type ObjectTableVirtualizerModel,
} from "./useObjectTableVirtualizer.js";

interface ObjectTableRenderModelOptions {
  focusedTableRef: RefObject<HTMLDivElement | null>;
  rows: ObjectRow[];
}

export interface ObjectTableRenderModel extends ObjectTableModel {
  virtualizer: ObjectTableVirtualizerModel;
}

export function useObjectTableRenderModel({
  focusedTableRef,
  rows,
}: ObjectTableRenderModelOptions): ObjectTableRenderModel {
  const tableModel = useObjectTableModel({ rows });
  const virtualizer = useObjectTableVirtualizer({
    focusedTableRef,
    tableRows: tableModel.tableRows,
  });

  return {
    ...tableModel,
    virtualizer,
  };
}
