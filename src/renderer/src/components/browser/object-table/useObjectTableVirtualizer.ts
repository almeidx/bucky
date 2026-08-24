import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import {
  getObjectTableVirtualLayout,
  OBJECT_TABLE_ESTIMATED_ROW_HEIGHT,
  type ObjectTableVirtualLayout,
} from "./objectTableVirtualLayout.js";

export interface ObjectTableVirtualizerRow {
  id: string;
}

interface ObjectTableVirtualizerOptions {
  activeRowIndex?: number;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  tableRows: readonly ObjectTableVirtualizerRow[];
}

export interface ObjectTableVirtualizerModel extends ObjectTableVirtualLayout {
  measureElement(element: HTMLTableRowElement | null): void;
}

export interface ObjectTableFocusedVirtualizerModel extends ObjectTableVirtualizerModel {
  activeRowRendered: boolean;
}

export function useObjectTableVirtualizer({
  activeRowIndex,
  focusedTableRef,
  tableRows,
}: ObjectTableVirtualizerOptions): ObjectTableFocusedVirtualizerModel {
  const getItemKey = useCallback((index: number) => tableRows[index]?.id ?? index, [tableRows]);
  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: tableRows.length,
    estimateSize: () => OBJECT_TABLE_ESTIMATED_ROW_HEIGHT,
    getItemKey,
    getScrollElement: () => focusedTableRef.current,
    initialRect: { height: 600, width: 1000 },
    overscan: 16,
    useFlushSync: false,
  });
  const virtualLayout = getObjectTableVirtualLayout({
    tableRowCount: tableRows.length,
    totalSize: rowVirtualizer.getTotalSize(),
    virtualRows: rowVirtualizer.getVirtualItems(),
  });
  const lastScrolledActiveRowIndexRef = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    if (activeRowIndex === undefined || activeRowIndex < 0 || activeRowIndex >= tableRows.length) {
      lastScrolledActiveRowIndexRef.current = undefined;
      return;
    }
    if (lastScrolledActiveRowIndexRef.current === activeRowIndex) {
      return;
    }
    lastScrolledActiveRowIndexRef.current = activeRowIndex;
    rowVirtualizer.scrollToIndex(activeRowIndex, { align: "auto" });
  }, [activeRowIndex, rowVirtualizer, tableRows.length]);

  return {
    ...virtualLayout,
    activeRowRendered:
      activeRowIndex !== undefined &&
      virtualLayout.virtualRowsToRender.some((row) => row.index === activeRowIndex),
    measureElement: (element) => rowVirtualizer.measureElement(element),
  };
}
