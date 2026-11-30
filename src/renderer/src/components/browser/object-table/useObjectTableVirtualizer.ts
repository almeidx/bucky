import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import type { ObjectTableVirtualRow } from "./objectTableTypes.js";

const OBJECT_TABLE_ESTIMATED_ROW_HEIGHT = 34;

export interface ObjectTableVirtualizerRow {
	id: string;
}

interface ObjectTableVirtualizerOptions {
	activeRowIndex?: number;
	focusedTableRef: RefObject<HTMLDivElement | null>;
	tableRows: readonly ObjectTableVirtualizerRow[];
}

export interface ObjectTableVirtualizerModel extends ObjectTableVirtualLayout {
	cancelPendingActiveRowReveal: () => void;
	measureElement: (element: HTMLTableRowElement | null) => void;
	requestActiveRowReveal: () => void;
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
	const pendingActiveRowRevealRef = useRef<number | undefined>(undefined);
	const activeRowIndexRef = useRef(activeRowIndex);
	const activeRowVisibleRef = useRef(false);
	const visibilityActiveRowIndexRef = useRef<number | undefined>(undefined);
	const navigationAnimationFrameRef = useRef<number | undefined>(undefined);
	const resizeRestorePendingRef = useRef(false);
	const resizeAnimationFrameRef = useRef<number | undefined>(undefined);
	useLayoutEffect(() => {
		activeRowIndexRef.current = activeRowIndex;
	}, [activeRowIndex]);
	const cancelPendingActiveRowReveal = useCallback((): void => {
		pendingActiveRowRevealRef.current = undefined;
		resizeRestorePendingRef.current = false;
		if (navigationAnimationFrameRef.current !== undefined) {
			cancelAnimationFrame(navigationAnimationFrameRef.current);
			navigationAnimationFrameRef.current = undefined;
		}
		if (resizeAnimationFrameRef.current !== undefined) {
			cancelAnimationFrame(resizeAnimationFrameRef.current);
			resizeAnimationFrameRef.current = undefined;
		}
	}, []);
	const requestActiveRowReveal = useCallback((): void => {
		if (navigationAnimationFrameRef.current !== undefined) {
			cancelAnimationFrame(navigationAnimationFrameRef.current);
		}
		navigationAnimationFrameRef.current = requestAnimationFrame(() => {
			navigationAnimationFrameRef.current = undefined;
			const requestedRowIndex = activeRowIndexRef.current;
			if (requestedRowIndex === undefined || requestedRowIndex < 0 || requestedRowIndex >= tableRows.length) {
				return;
			}
			lastScrolledActiveRowIndexRef.current = requestedRowIndex;
			pendingActiveRowRevealRef.current = requestedRowIndex;
			rowVirtualizer.scrollToIndex(requestedRowIndex, { align: "auto" });
		});
	}, [rowVirtualizer, tableRows.length]);

	useLayoutEffect(() => {
		if (activeRowIndex === undefined || activeRowIndex < 0 || activeRowIndex >= tableRows.length) {
			lastScrolledActiveRowIndexRef.current = undefined;
			pendingActiveRowRevealRef.current = undefined;
			return;
		}
		if (lastScrolledActiveRowIndexRef.current === activeRowIndex) {
			return;
		}
		lastScrolledActiveRowIndexRef.current = activeRowIndex;
		pendingActiveRowRevealRef.current = activeRowIndex;
		rowVirtualizer.scrollToIndex(activeRowIndex, { align: "auto" });
	}, [activeRowIndex, rowVirtualizer, tableRows.length]);

	useLayoutEffect(() => {
		const scrollContainer = focusedTableRef.current;
		if (
			!scrollContainer ||
			activeRowIndex === undefined ||
			activeRowIndex < 0 ||
			activeRowIndex >= tableRows.length ||
			pendingActiveRowRevealRef.current !== activeRowIndex
		) {
			return;
		}
		const animationFrame = requestAnimationFrame(() => {
			if (pendingActiveRowRevealRef.current !== activeRowIndex) {
				return;
			}
			if (correctActiveRowWithinDataViewport(scrollContainer, activeRowIndex)) {
				pendingActiveRowRevealRef.current = undefined;
			}
		});
		return () => cancelAnimationFrame(animationFrame);
	}, [activeRowIndex, focusedTableRef, tableRows.length, virtualLayout.virtualRowsToRender]);

	useLayoutEffect(() => {
		const scrollContainer = focusedTableRef.current;
		if (!scrollContainer || activeRowIndex === undefined || activeRowIndex < 0 || activeRowIndex >= tableRows.length) {
			return;
		}
		const activeRowVisible = (): boolean => {
			const activeRow = scrollContainer.querySelector<HTMLTableRowElement>(`tbody tr[data-index="${activeRowIndex}"]`);
			const sortSurface = scrollContainer.firstElementChild;
			if (!activeRow || !sortSurface) {
				return false;
			}
			const rowRect = activeRow.getBoundingClientRect();
			const scrollRect = scrollContainer.getBoundingClientRect();
			const dataViewportTop = Math.max(scrollRect.top, sortSurface.getBoundingClientRect().bottom);
			return rowRect.top >= dataViewportTop - 1 && rowRect.bottom <= scrollRect.bottom + 1;
		};
		if (visibilityActiveRowIndexRef.current !== activeRowIndex) {
			visibilityActiveRowIndexRef.current = activeRowIndex;
			activeRowVisibleRef.current = false;
		}
		const updateActiveRowVisibility = (): void => {
			activeRowVisibleRef.current = activeRowVisible();
		};
		let visibilityAnimationFrame = requestAnimationFrame(updateActiveRowVisibility);
		const updateActiveRowVisibilityAfterScroll = (): void => {
			cancelAnimationFrame(visibilityAnimationFrame);
			visibilityAnimationFrame = requestAnimationFrame(updateActiveRowVisibility);
		};
		const restoreFocusedActiveRow = (): void => {
			const grid = scrollContainer.querySelector('[role="grid"]');
			if (grid === document.activeElement && resizeRestorePendingRef.current) {
				resizeRestorePendingRef.current = false;
				pendingActiveRowRevealRef.current = activeRowIndex;
				rowVirtualizer.scrollToIndex(activeRowIndex, { align: "auto" });
				let remainingCorrectionFrames = 4;
				const correctAfterResize = (): void => {
					if (pendingActiveRowRevealRef.current !== activeRowIndex) {
						return;
					}
					if (correctActiveRowWithinDataViewport(scrollContainer, activeRowIndex)) {
						pendingActiveRowRevealRef.current = undefined;
						return;
					}
					remainingCorrectionFrames -= 1;
					if (remainingCorrectionFrames > 0) {
						resizeAnimationFrameRef.current = requestAnimationFrame(correctAfterResize);
					}
				};
				resizeAnimationFrameRef.current = requestAnimationFrame(correctAfterResize);
			}
		};
		const cleanupListeners = (): void => {
			cancelAnimationFrame(visibilityAnimationFrame);
			scrollContainer.removeEventListener("scroll", updateActiveRowVisibilityAfterScroll);
			scrollContainer.removeEventListener("wheel", cancelPendingActiveRowReveal);
		};
		const restoreAfterResize = (): void => {
			const grid = scrollContainer.querySelector('[role="grid"]');
			if (grid === document.activeElement && activeRowVisibleRef.current) {
				resizeRestorePendingRef.current = true;
			}
			if (!resizeRestorePendingRef.current) {
				return;
			}
			if (resizeAnimationFrameRef.current !== undefined) {
				cancelAnimationFrame(resizeAnimationFrameRef.current);
			}
			resizeAnimationFrameRef.current = requestAnimationFrame(() => {
				resizeAnimationFrameRef.current = requestAnimationFrame(restoreFocusedActiveRow);
			});
		};
		const cleanupResize = (): void => {
			if (resizeAnimationFrameRef.current !== undefined) {
				cancelAnimationFrame(resizeAnimationFrameRef.current);
				resizeAnimationFrameRef.current = undefined;
			}
			cleanupListeners();
		};
		scrollContainer.addEventListener("scroll", updateActiveRowVisibilityAfterScroll);
		scrollContainer.addEventListener("wheel", cancelPendingActiveRowReveal, { passive: true });
		if (typeof ResizeObserver === "undefined") {
			window.addEventListener("resize", restoreAfterResize);
			return () => {
				cleanupResize();
				window.removeEventListener("resize", restoreAfterResize);
			};
		}
		const observer = new ResizeObserver(restoreAfterResize);
		observer.observe(scrollContainer);
		return () => {
			observer.disconnect();
			cleanupResize();
		};
	}, [activeRowIndex, cancelPendingActiveRowReveal, focusedTableRef, rowVirtualizer, tableRows.length]);

	return {
		...virtualLayout,
		activeRowRendered:
			activeRowIndex !== undefined && virtualLayout.virtualRowsToRender.some((row) => row.index === activeRowIndex),
		cancelPendingActiveRowReveal,
		measureElement: (element) => rowVirtualizer.measureElement(element),
		requestActiveRowReveal,
	};
}

interface ObjectTableMeasuredVirtualRow extends ObjectTableVirtualRow {
	end: number;
	start: number;
}

interface ObjectTableVirtualLayoutInput {
	tableRowCount: number;
	totalSize: number;
	virtualRows: readonly ObjectTableMeasuredVirtualRow[];
}

interface ObjectTableVirtualLayout {
	bottomPadding: number;
	topPadding: number;
	virtualized: boolean;
	virtualRowsToRender: readonly ObjectTableVirtualRow[];
}

/** Rows to render and the spacer heights around them; every row when nothing has been measured yet. */
export function getObjectTableVirtualLayout({
	tableRowCount,
	totalSize,
	virtualRows,
}: ObjectTableVirtualLayoutInput): ObjectTableVirtualLayout {
	const virtualRowsToRender =
		virtualRows.length > 0 ? virtualRows : Array.from({ length: tableRowCount }, (_row, index) => ({ index }));
	const firstVirtualRow = virtualRows[0];
	const lastVirtualRow = virtualRows.at(-1);

	return {
		bottomPadding: lastVirtualRow === undefined ? 0 : Math.max(0, totalSize - lastVirtualRow.end),
		topPadding: firstVirtualRow?.start ?? 0,
		virtualized: virtualRows.length > 0,
		virtualRowsToRender,
	};
}

function correctActiveRowWithinDataViewport(scrollContainer: HTMLDivElement, activeRowIndex: number): boolean {
	const activeRow = scrollContainer.querySelector<HTMLTableRowElement>(`tbody tr[data-index="${activeRowIndex}"]`);
	const sortSurface = scrollContainer.firstElementChild;
	if (!activeRow || !sortSurface) {
		return false;
	}
	const rowRect = activeRow.getBoundingClientRect();
	const scrollRect = scrollContainer.getBoundingClientRect();
	const dataViewportTop = Math.max(scrollRect.top, sortSurface.getBoundingClientRect().bottom);
	if (rowRect.top < dataViewportTop - 1) {
		scrollContainer.scrollTop += rowRect.top - dataViewportTop;
	} else if (rowRect.bottom > scrollRect.bottom + 1) {
		scrollContainer.scrollTop += rowRect.bottom - scrollRect.bottom;
	}
	return true;
}
