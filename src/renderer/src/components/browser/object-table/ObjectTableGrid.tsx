import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ObjectTableGridTable, type ObjectTableGridTableProps } from "./ObjectTableGridTable.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";
import { objectRowElementId, objectTableCellElementId } from "./objectTableRowPresentationModel.js";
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
  busy: boolean;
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
  busy,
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
  const [fallbackActiveRowElementId, setFallbackActiveRowElementId] = useState<string>();
  const [gridFocused, setGridFocused] = useState(false);
  const renderedRows = virtualizer.virtualRowsToRender.flatMap((virtualRow) => {
    const row = tableRows[virtualRow.index]?.original;
    return row ? [row] : [];
  });
  const preferredFallbackRow =
    renderedRows.find((row) => selectedRowIds.has(row.id)) ?? renderedRows[0];
  const preferredFallbackRowElementId = preferredFallbackRow
    ? objectRowElementId(preferredFallbackRow.id)
    : undefined;
  const renderedRowElementIds = new Set(renderedRows.map((row) => objectRowElementId(row.id)));
  const validFallbackRowElementId =
    fallbackActiveRowElementId && renderedRowElementIds.has(fallbackActiveRowElementId)
      ? fallbackActiveRowElementId
      : preferredFallbackRowElementId;
  const activeGridRowElementId = gridFocused
    ? activeRowElementId
      ? activeRowRendered
        ? activeRowElementId
        : validFallbackRowElementId
      : validFallbackRowElementId
    : undefined;
  const activeCellElementId = activeGridRowElementId
    ? objectTableCellElementId(activeGridRowElementId, activeColumnIndex)
    : undefined;

  useEffect(() => {
    if (activeRowElementId && activeRowRendered) {
      // oxlint-disable-next-line react/set-state-in-effect -- Virtualization reports when the active row becomes rendered; this state preserves that rendered fallback for focus.
      setFallbackActiveRowElementId(activeRowElementId);
    }
  }, [activeRowElementId, activeRowRendered]);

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

  const selectRowAndFocus: ObjectTableGridTableProps["onRowSelect"] = (row, index, event) => {
    const pointerColumnIndex = objectTablePointerColumnIndex(event);
    if (pointerColumnIndex !== undefined) {
      setActiveColumnIndex(pointerColumnIndex);
    }
    setFallbackActiveRowElementId(objectRowElementId(row.id));
    gridRef.current?.focus({ preventScroll: true });
    onRowSelect(row, index, event);
  };

  return (
    <div
      aria-busy={busy}
      className="object-table"
      data-slot="object-table-scroll"
      ref={focusedTableRef}
      onContextMenu={onWorkspaceContextMenu}
      onScroll={onScroll}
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
          setFallbackActiveRowElementId((current) => current ?? preferredFallbackRowElementId);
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
