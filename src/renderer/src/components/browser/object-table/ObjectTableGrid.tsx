import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ObjectTableGridTable, type ObjectTableGridTableProps } from "./ObjectTableGridTable.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import { objectTableCellElementId } from "./objectTableRowPresentationModel.js";
import type { ObjectTableSortColumn } from "./objectTableTypes.js";

interface ObjectTableGridProps extends Omit<
  ObjectTableGridTableProps,
  | "activeCellElementId"
  | "activeRowElementId"
  | "columnCount"
  | "gridRef"
  | "onBlur"
  | "onFocus"
  | "onKeyDown"
> {
  activeRowElementId?: string;
  activeRowRendered: boolean;
  emptyState?: ReactNode;
  focusedTableRef: RefObject<HTMLDivElement | null>;
  onKeyDown(event: KeyboardEvent<HTMLElement>): void;
  onScroll(): void;
  onWorkspaceContextMenu(event: React.MouseEvent<HTMLDivElement>): void;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

// Deliberate shadcn boundary: TanStack Virtual must own this native table's scroll and
// measurement element. Wrapping it in Table/ScrollArea changes that contract; controls,
// feedback, and row status inside the grid still use stock shadcn primitives.
export function ObjectTableGrid({
  activeRowElementId,
  activeRowRendered,
  emptyState,
  focusedTableRef,
  headerGroups,
  leafColumns,
  loading,
  selectedRowIds,
  sort,
  tableRows,
  virtualizer,
  onKeyDown,
  onOpenRow,
  onRowAuxClick,
  onRowContextMenu,
  onRowSelect,
  onScroll,
  onWorkspaceContextMenu,
  onSort,
}: ObjectTableGridProps): ReactElement {
  const columnCount = leafColumns.length;
  const gridRef = useRef<HTMLTableElement>(null);
  const [activeColumnIndex, setActiveColumnIndex] = useState(1);
  const [gridFocused, setGridFocused] = useState(false);
  const [visibleActiveCellElementId, setVisibleActiveCellElementId] = useState<string>();
  const activeGridRowElementId =
    gridFocused && activeRowElementId && activeRowRendered ? activeRowElementId : undefined;
  const candidateActiveCellElementId = activeGridRowElementId
    ? objectTableCellElementId(activeGridRowElementId, activeColumnIndex)
    : undefined;
  const activeCellElementId =
    candidateActiveCellElementId === visibleActiveCellElementId
      ? candidateActiveCellElementId
      : undefined;

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const scrollContainer = focusedTableRef.current;
    if (!grid || !scrollContainer) {
      return;
    }
    const clampActiveColumn = (): void => {
      const visibleColumnIndices = objectTableVisibleColumnIndices(grid);
      setActiveColumnIndex((current) =>
        visibleColumnIndices.includes(current) ? current : visibleColumnIndices[0]!,
      );
    };
    clampActiveColumn();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", clampActiveColumn);
      return () => window.removeEventListener("resize", clampActiveColumn);
    }
    const observer = new ResizeObserver(clampActiveColumn);
    observer.observe(scrollContainer);
    return () => observer.disconnect();
  }, [focusedTableRef, tableRows, virtualizer.virtualRowsToRender]);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    const scrollContainer = focusedTableRef.current;
    if (!grid || !scrollContainer || !candidateActiveCellElementId) {
      setVisibleActiveCellElementId(undefined);
      return;
    }
    const updateVisibleActiveCell = (): void => {
      const candidate = document.getElementById(candidateActiveCellElementId);
      const sortSurface = scrollContainer.firstElementChild;
      if (!candidate || !grid.contains(candidate) || !sortSurface) {
        setVisibleActiveCellElementId(undefined);
        return;
      }
      const cellRect = candidate.getBoundingClientRect();
      const scrollRect = scrollContainer.getBoundingClientRect();
      const dataViewportTop = Math.max(scrollRect.top, sortSurface.getBoundingClientRect().bottom);
      const style = getComputedStyle(candidate);
      const hasLayoutGeometry = scrollRect.width > 0 || scrollRect.height > 0;
      const visible =
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        (!hasLayoutGeometry ||
          (cellRect.top >= dataViewportTop - 1 && cellRect.bottom <= scrollRect.bottom + 1));
      setVisibleActiveCellElementId(visible ? candidateActiveCellElementId : undefined);
    };
    updateVisibleActiveCell();
    const layoutAnimationFrame = requestAnimationFrame(updateVisibleActiveCell);
    scrollContainer.addEventListener("scroll", updateVisibleActiveCell);
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateVisibleActiveCell);
      return () => {
        cancelAnimationFrame(layoutAnimationFrame);
        scrollContainer.removeEventListener("scroll", updateVisibleActiveCell);
        window.removeEventListener("resize", updateVisibleActiveCell);
      };
    }
    let resizeAnimationFrame: number | undefined;
    const updateAfterResize = (): void => {
      if (resizeAnimationFrame !== undefined) {
        cancelAnimationFrame(resizeAnimationFrame);
      }
      resizeAnimationFrame = requestAnimationFrame(updateVisibleActiveCell);
    };
    const observer = new ResizeObserver(updateAfterResize);
    observer.observe(scrollContainer);
    return () => {
      cancelAnimationFrame(layoutAnimationFrame);
      if (resizeAnimationFrame !== undefined) {
        cancelAnimationFrame(resizeAnimationFrame);
      }
      observer.disconnect();
      scrollContainer.removeEventListener("scroll", updateVisibleActiveCell);
    };
  }, [candidateActiveCellElementId, focusedTableRef, virtualizer.virtualRowsToRender]);

  const selectRowAndFocus: ObjectTableGridTableProps["onRowSelect"] = (row, index, event) => {
    const pointerColumnIndex = objectTablePointerColumnIndex(event);
    if (pointerColumnIndex !== undefined) {
      setActiveColumnIndex(pointerColumnIndex);
    }
    gridRef.current?.focus({ preventScroll: true });
    onRowSelect(row, index, event);
  };

  return (
    <div
      className="object-table"
      data-slot="object-table-scroll"
      ref={focusedTableRef}
      onContextMenu={onWorkspaceContextMenu}
      onScroll={onScroll}
      onWheel={virtualizer.cancelPendingActiveRowReveal}
    >
      <ObjectTableSortHeaderTable
        headerGroups={headerGroups}
        leafColumns={leafColumns}
        sort={sort}
        onSort={onSort}
      />
      <ObjectTableGridTable
        activeCellElementId={activeCellElementId}
        activeRowElementId={activeGridRowElementId}
        columnCount={columnCount}
        gridRef={gridRef}
        headerGroups={headerGroups}
        leafColumns={leafColumns}
        loading={loading}
        selectedRowIds={selectedRowIds}
        sort={sort}
        tableRows={tableRows}
        virtualizer={virtualizer}
        onBlur={() => setGridFocused(false)}
        onFocus={() => {
          setGridFocused(true);
          setActiveColumnIndex((current) => {
            const visibleColumnIndices = objectTableVisibleColumnIndices(gridRef.current);
            return visibleColumnIndices.includes(current) ? current : visibleColumnIndices[0]!;
          });
        }}
        onKeyDown={(event) => {
          if (event.target === event.currentTarget) {
            const key = event.key;
            if (isObjectTableHorizontalNavigationKey(key) && activeGridRowElementId !== undefined) {
              event.preventDefault();
              const visibleColumnIndices = objectTableVisibleColumnIndices(gridRef.current);
              setActiveColumnIndex((current) =>
                nextObjectTableColumnIndex(current, key, visibleColumnIndices),
              );
              return;
            }
            onKeyDown(event);
          }
        }}
        onOpenRow={onOpenRow}
        onRowAuxClick={onRowAuxClick}
        onRowContextMenu={onRowContextMenu}
        onRowSelect={selectRowAndFocus}
      />
      {emptyState}
    </div>
  );
}

function objectTablePointerColumnIndex(
  event: Parameters<ObjectTableGridTableProps["onRowSelect"]>[2],
): number | undefined {
  const target = event.target;
  if (!(target instanceof Element)) {
    return undefined;
  }
  const cell = target.closest<HTMLElement>("[aria-colindex]");
  if (!cell) {
    return undefined;
  }
  const columnIndex = Number(cell.getAttribute("aria-colindex"));
  return Number.isInteger(columnIndex) ? columnIndex : undefined;
}

export type ObjectTableHorizontalNavigationKey = "ArrowLeft" | "ArrowRight";

function isObjectTableHorizontalNavigationKey(
  key: string,
): key is ObjectTableHorizontalNavigationKey {
  return key === "ArrowLeft" || key === "ArrowRight";
}

export function nextObjectTableColumnIndex(
  current: number,
  key: ObjectTableHorizontalNavigationKey,
  visibleColumnIndices: readonly number[],
): number {
  const currentPosition = visibleColumnIndices.indexOf(current);
  const normalizedPosition = currentPosition < 0 ? 0 : currentPosition;
  const direction = key === "ArrowRight" ? 1 : -1;
  const nextPosition = Math.max(
    0,
    Math.min(visibleColumnIndices.length - 1, normalizedPosition + direction),
  );
  return visibleColumnIndices[nextPosition] ?? 1;
}

export function objectTableVisibleColumnIndices(table: HTMLTableElement | null): number[] {
  const firstDataRow = table?.tBodies[0]?.querySelector<HTMLTableRowElement>(
    'tr:not([aria-hidden="true"])',
  );
  if (!firstDataRow || typeof window === "undefined") {
    return [1];
  }
  const indices = Array.from(firstDataRow.cells).flatMap((cell) => {
    if (window.getComputedStyle(cell).display === "none") {
      return [];
    }
    const columnIndex = Number(cell.getAttribute("aria-colindex"));
    return Number.isInteger(columnIndex) ? [columnIndex] : [];
  });
  return indices.length > 0 ? indices : [1];
}
