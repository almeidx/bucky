import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, type RefObject } from "react";
import {
  getObjectTableVirtualLayout,
  type ObjectTableVirtualLayout,
} from "./objectTableVirtualLayout.js";

export interface ObjectTableVirtualizerRow {
  id: string;
}

interface ObjectTableVirtualizerOptions {
  focusedTableRef: RefObject<HTMLDivElement | null>;
  tableRows: readonly ObjectTableVirtualizerRow[];
}

export interface ObjectTableVirtualizerModel extends ObjectTableVirtualLayout {
  measureElement(element: HTMLTableRowElement | null): void;
}

export function useObjectTableVirtualizer({
  focusedTableRef,
  tableRows,
}: ObjectTableVirtualizerOptions): ObjectTableVirtualizerModel {
  const getItemKey = useCallback((index: number) => tableRows[index]?.id ?? index, [tableRows]);
  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: tableRows.length,
    estimateSize: () => 34,
    getItemKey,
    getScrollElement: () => focusedTableRef.current,
    initialRect: { height: 600, width: 1000 },
    overscan: 16,
    useFlushSync: false,
  });

  return {
    ...getObjectTableVirtualLayout({
      tableRowCount: tableRows.length,
      totalSize: rowVirtualizer.getTotalSize(),
      virtualRows: rowVirtualizer.getVirtualItems(),
    }),
    measureElement: (element) => rowVirtualizer.measureElement(element),
  };
}
