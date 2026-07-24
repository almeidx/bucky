import type { ObjectTableVirtualRow } from "./objectTableTypes.js";

export const OBJECT_TABLE_ESTIMATED_ROW_HEIGHT = 34;

interface ObjectTableMeasuredVirtualRow extends ObjectTableVirtualRow {
  end: number;
  start: number;
}

interface ObjectTableVirtualLayoutInput {
  tableRowCount: number;
  totalSize: number;
  virtualRows: readonly ObjectTableMeasuredVirtualRow[];
}

export interface ObjectTableVirtualLayout {
  bottomPadding: number;
  topPadding: number;
  virtualized: boolean;
  virtualRowsToRender: readonly ObjectTableVirtualRow[];
}

export function getObjectTableVirtualLayout({
  tableRowCount,
  totalSize,
  virtualRows,
}: ObjectTableVirtualLayoutInput): ObjectTableVirtualLayout {
  const virtualRowsToRender =
    virtualRows.length > 0
      ? virtualRows
      : Array.from({ length: tableRowCount }, (_row, index) => ({ index }));
  const firstVirtualRow = virtualRows[0];
  const lastVirtualRow = virtualRows.at(-1);

  return {
    bottomPadding: lastVirtualRow === undefined ? 0 : Math.max(0, totalSize - lastVirtualRow.end),
    topPadding: firstVirtualRow?.start ?? 0,
    virtualized: virtualRows.length > 0,
    virtualRowsToRender,
  };
}
