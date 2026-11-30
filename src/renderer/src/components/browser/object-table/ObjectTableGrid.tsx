import { useThrottledCallback } from "@tanstack/react-pacer/throttler";
import { type ReactElement, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { objectTableRef } from "../../../app/focusTargets.js";
import { prefetchNextPage } from "../../../app/prefixes/prefixListing.js";
import { getObjectPage } from "../../../state/objectPageStore.js";
import { getRendererActiveTab } from "../../../state/rendererSnapshotStore.js";
import { handleTableKeyDown, selectRow } from "../selection/objectSelection.js";
import { openWorkspaceContextMenu } from "../shell/browserPanelActions.js";
import { ObjectTableGridTable, type ObjectTableGridTableProps } from "./ObjectTableGridTable.js";
import { objectTableCellElementId } from "./objectTableRowPresentationModel.js";
import { ObjectTableSortHeaderTable } from "./ObjectTableSortHeaderTable.js";

interface ObjectTableGridProps extends Omit<
	ObjectTableGridTableProps,
	| "activeCellElementId"
	| "activeRowElementId"
	| "columnCount"
	| "gridRef"
	| "onBlur"
	| "onFocus"
	| "onKeyDown"
	| "onRowSelect"
> {
	activeRowElementId?: string;
	activeRowRendered: boolean;
	emptyState?: ReactNode;
}

// Deliberate shadcn boundary: TanStack Virtual must own this native table's scroll and
// measurement element. Wrapping it in Table/ScrollArea changes that contract; controls,
// feedback, and row status inside the grid still use stock shadcn primitives.
export function ObjectTableGrid({
	activeRowElementId,
	activeRowRendered,
	emptyState,
	headerGroups,
	leafColumns,
	loading,
	selectedRowIds,
	sort,
	tableRows,
	virtualizer,
}: ObjectTableGridProps): ReactElement {
	const columnCount = leafColumns.length;
	const prefetchOnScroll = useObjectTablePrefetchScroll();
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
		candidateActiveCellElementId === visibleActiveCellElementId ? candidateActiveCellElementId : undefined;

	useLayoutEffect(() => {
		const grid = gridRef.current;
		const scrollContainer = objectTableRef.current;
		if (!grid || !scrollContainer) {
			return;
		}
		const clampActiveColumn = (): void => {
			const visibleColumnIndices = objectTableVisibleColumnIndices(grid);
			setActiveColumnIndex((current) => (visibleColumnIndices.includes(current) ? current : visibleColumnIndices[0]!));
		};
		clampActiveColumn();
		if (typeof ResizeObserver === "undefined") {
			window.addEventListener("resize", clampActiveColumn);
			return () => window.removeEventListener("resize", clampActiveColumn);
		}
		const observer = new ResizeObserver(clampActiveColumn);
		observer.observe(scrollContainer);
		return () => observer.disconnect();
	}, [tableRows, virtualizer.virtualRowsToRender]);

	useLayoutEffect(() => {
		const grid = gridRef.current;
		const scrollContainer = objectTableRef.current;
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
				(!hasLayoutGeometry || (cellRect.top >= dataViewportTop - 1 && cellRect.bottom <= scrollRect.bottom + 1));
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
	}, [candidateActiveCellElementId, virtualizer.virtualRowsToRender]);

	const selectRowAndFocus: ObjectTableGridTableProps["onRowSelect"] = (row, index, event) => {
		const pointerColumnIndex = objectTablePointerColumnIndex(event);
		if (pointerColumnIndex !== undefined) {
			setActiveColumnIndex(pointerColumnIndex);
		}
		gridRef.current?.focus({ preventScroll: true });
		void selectRow(row, index, event);
	};

	return (
		<div
			className="object-table"
			data-slot="object-table-scroll"
			ref={objectTableRef}
			onContextMenu={openWorkspaceContextMenu}
			onScroll={prefetchOnScroll}
			onWheel={virtualizer.cancelPendingActiveRowReveal}
		>
			<ObjectTableSortHeaderTable headerGroups={headerGroups} leafColumns={leafColumns} sort={sort} />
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
							setActiveColumnIndex((current) => nextObjectTableColumnIndex(current, key, visibleColumnIndices));
							return;
						}
						void handleTableKeyDown(event);
						if (event.defaultPrevented && isObjectTableVerticalNavigationKey(key)) {
							virtualizer.requestActiveRowReveal();
						}
					}
				}}
				onRowSelect={selectRowAndFocus}
			/>
			{emptyState}
		</div>
	);
}

const OBJECT_TABLE_PREFETCH_THRESHOLD_PX = 320;
const OBJECT_TABLE_SCROLL_THROTTLE_MS = 50;

/** Scroll handler that loads the next page once per continuation token when the list nears its end. */
function useObjectTablePrefetchScroll(): () => void {
	const triggeredPrefetchKeyRef = useRef<string | undefined>(undefined);
	return useThrottledCallback(
		() => {
			const element = objectTableRef.current;
			if (!element) {
				return;
			}
			const nearEnd =
				element.scrollTop + element.clientHeight > element.scrollHeight - OBJECT_TABLE_PREFETCH_THRESHOLD_PX;
			if (!nearEnd) {
				triggeredPrefetchKeyRef.current = undefined;
				return;
			}
			const key = objectTablePrefetchKey();
			if (!key || triggeredPrefetchKeyRef.current === key) {
				return;
			}
			triggeredPrefetchKeyRef.current = key;
			void prefetchNextPage();
		},
		{
			leading: true,
			trailing: true,
			wait: OBJECT_TABLE_SCROLL_THROTTLE_MS,
		},
	);
}

function objectTablePrefetchKey(): string | undefined {
	const page = getObjectPage();
	const activeTab = getRendererActiveTab();
	if (!activeTab?.connectionId || !activeTab.bucket || !page.continuationToken || !page.isTruncated || page.loading) {
		return undefined;
	}
	return JSON.stringify([
		activeTab.id,
		activeTab.connectionId,
		activeTab.bucket,
		activeTab.prefix,
		page.continuationToken,
	]);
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

function isObjectTableVerticalNavigationKey(key: string): boolean {
	return (
		key === "ArrowDown" ||
		key === "ArrowUp" ||
		key === "End" ||
		key === "Home" ||
		key === "PageDown" ||
		key === "PageUp"
	);
}

function isObjectTableHorizontalNavigationKey(key: string): key is ObjectTableHorizontalNavigationKey {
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
	const nextPosition = Math.max(0, Math.min(visibleColumnIndices.length - 1, normalizedPosition + direction));
	return visibleColumnIndices[nextPosition] ?? 1;
}

export function objectTableVisibleColumnIndices(table: HTMLTableElement | null): number[] {
	const firstDataRow = table?.tBodies[0]?.querySelector<HTMLTableRowElement>('tr:not([aria-hidden="true"])');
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
