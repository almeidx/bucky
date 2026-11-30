import type { Column, HeaderGroup } from "@tanstack/react-table";
import { type ReactElement, useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { ObjectRow } from "../../../../../shared/types.js";
import { ObjectTableColGroup } from "./ObjectTableColGroup.js";
import type { ObjectTableFeatures } from "./objectTableColumnMetadata.js";
import { ObjectTableHeader } from "./ObjectTableHeader.js";
import { ObjectTableResponsiveSortMenu } from "./ObjectTableResponsiveSortMenu.js";
import {
	OBJECT_TABLE_SORT_COLUMN_SET,
	type ObjectTableSortColumn,
	type ObjectTableSortState,
} from "./objectTableTypes.js";

interface ObjectTableSortHeaderTableProps {
	headerGroups: HeaderGroup<ObjectTableFeatures, ObjectRow>[];
	leafColumns: Column<ObjectTableFeatures, ObjectRow>[];
	sort?: ObjectTableSortState;
	onSort: (column: ObjectTableSortColumn) => Promise<void>;
}

export function ObjectTableSortHeaderTable({
	headerGroups,
	leafColumns,
	sort,
	onSort,
}: ObjectTableSortHeaderTableProps): ReactElement {
	const { attachSurface, compact, controlOwnerId, menuOpen, setMenuOpen } = useObjectTableSortLayout(sort?.column);

	return (
		<div className="sticky top-0 z-1 bg-background" ref={attachSurface}>
			{compact ? (
				<ObjectTableResponsiveSortMenu
					controlOwnerId={controlOwnerId}
					open={menuOpen}
					sort={sort}
					onOpenChange={setMenuOpen}
					onSort={onSort}
				/>
			) : (
				<table
					className="w-full table-fixed bg-background text-xs"
					data-object-table-sort-header=""
					role="presentation"
				>
					<ObjectTableColGroup leafColumns={leafColumns} />
					<ObjectTableHeader controlOwnerId={controlOwnerId} headerGroups={headerGroups} sort={sort} onSort={onSort} />
				</table>
			)}
		</div>
	);
}

const OBJECT_TABLE_WIDE_SORT_MIN_REM = 56;
const DEFAULT_ROOT_FONT_SIZE = 16;

type ObjectTableSortControlKind = "compact" | "compact-item" | "wide";

interface FocusedObjectTableSortControl {
	column?: ObjectTableSortColumn;
	kind: ObjectTableSortControlKind;
}

interface PendingObjectTableSortFocus {
	column?: ObjectTableSortColumn;
	kind: "compact" | "wide";
}

interface ObjectTableSortLayout {
	compact: boolean;
	controlOwnerId: string;
	menuOpen: boolean;
	setMenuOpen: (open: boolean) => void;
	attachSurface: (element: HTMLDivElement | null) => void;
}

function useObjectTableSortLayout(currentSortColumn: ObjectTableSortColumn | undefined): ObjectTableSortLayout {
	const controlOwnerId = useId();
	const [surface, setSurface] = useState<HTMLDivElement | null>(null);
	const [compact, setCompact] = useState(initialCompactSortLayout);
	const [menuOpen, setMenuOpenState] = useState(false);
	const compactRef = useRef(compact);
	const currentSortColumnRef = useRef(currentSortColumn);
	const resizeFocusedControlRef = useRef<FocusedObjectTableSortControl | undefined>(undefined);
	const preservedFocusColumnRef = useRef<ObjectTableSortColumn | undefined>(currentSortColumn);
	const previousSortColumnRef = useRef(currentSortColumn);
	const menuOpenRef = useRef(menuOpen);
	const pendingFocusRef = useRef<PendingObjectTableSortFocus | undefined>(undefined);

	useLayoutEffect(() => {
		if (compactRef.current && currentSortColumn !== undefined && currentSortColumn !== previousSortColumnRef.current) {
			preservedFocusColumnRef.current = currentSortColumn;
		}
		previousSortColumnRef.current = currentSortColumn;
		currentSortColumnRef.current = currentSortColumn;
	}, [currentSortColumn]);

	const setMenuOpen = useCallback((open: boolean): void => {
		const nextOpen = compactRef.current && open;
		menuOpenRef.current = nextOpen;
		setMenuOpenState(nextOpen);
	}, []);

	useLayoutEffect(() => {
		if (!surface) {
			return;
		}
		let clearFocusSnapshotFrame: number | undefined;
		const captureFocusedControlForResize = (): void => {
			resizeFocusedControlRef.current = focusedObjectTableSortControl(controlOwnerId);
			if (clearFocusSnapshotFrame !== undefined) {
				window.cancelAnimationFrame(clearFocusSnapshotFrame);
			}
			clearFocusSnapshotFrame = window.requestAnimationFrame(() => {
				clearFocusSnapshotFrame = undefined;
				resizeFocusedControlRef.current = undefined;
			});
		};
		window.addEventListener("resize", captureFocusedControlForResize);
		return () => {
			window.removeEventListener("resize", captureFocusedControlForResize);
			if (clearFocusSnapshotFrame !== undefined) {
				window.cancelAnimationFrame(clearFocusSnapshotFrame);
			}
		};
	}, [controlOwnerId, surface]);

	useLayoutEffect(() => {
		const objectTable = surface?.parentElement;
		if (!surface || !objectTable?.classList.contains("object-table")) {
			return;
		}

		const update = (width: number): void => {
			if (width <= 0) {
				return;
			}
			const nextCompact = width < objectTableWideSortMinWidth();
			if (nextCompact === compactRef.current) {
				return;
			}

			const focusedControl = focusedObjectTableSortControl(controlOwnerId) ?? resizeFocusedControlRef.current;
			resizeFocusedControlRef.current = undefined;
			if (nextCompact) {
				if (focusedControl?.kind === "wide") {
					preservedFocusColumnRef.current = focusedControl.column;
					pendingFocusRef.current = { column: focusedControl.column, kind: "compact" };
				}
			} else {
				if (focusedControl?.kind === "compact" || focusedControl?.kind === "compact-item" || menuOpenRef.current) {
					pendingFocusRef.current = {
						column: focusedControl?.column ?? preservedFocusColumnRef.current ?? currentSortColumnRef.current ?? "name",
						kind: "wide",
					};
				}
				setMenuOpen(false);
			}

			compactRef.current = nextCompact;
			setCompact(nextCompact);
		};
		const updateFromElement = (): void => {
			update(objectTable.getBoundingClientRect().width);
		};

		updateFromElement();
		if (typeof ResizeObserver === "undefined") {
			window.addEventListener("resize", updateFromElement);
			return () => window.removeEventListener("resize", updateFromElement);
		}

		const observer = new ResizeObserver((entries) => {
			const entry = entries.find((item) => item.target === objectTable);
			if (entry) {
				update(entry.contentRect.width);
			}
		});
		observer.observe(objectTable);
		return () => observer.disconnect();
	}, [controlOwnerId, setMenuOpen, surface]);

	useLayoutEffect(() => {
		const pendingFocus = pendingFocusRef.current;
		pendingFocusRef.current = undefined;
		if (!pendingFocus || !surface) {
			return;
		}

		const restoreFocus = (): void => {
			const target =
				pendingFocus.kind === "compact"
					? surface.querySelector<HTMLElement>('[data-object-table-sort-control="compact"]')
					: surface.querySelector<HTMLElement>(
							`[data-object-table-sort-control="wide"][data-object-table-sort-column="${pendingFocus.column ?? "name"}"]`,
						);
			target?.focus();
		};
		restoreFocus();
		if (typeof window.requestAnimationFrame !== "function") {
			return;
		}
		const animationFrameId = window.requestAnimationFrame(() => {
			if (document.activeElement === document.body) {
				restoreFocus();
			}
		});
		return () => window.cancelAnimationFrame(animationFrameId);
	}, [compact, controlOwnerId, surface]);

	return {
		attachSurface: setSurface,
		compact,
		controlOwnerId,
		menuOpen,
		setMenuOpen,
	};
}

function initialCompactSortLayout(): boolean {
	return typeof window === "undefined" || window.innerWidth < objectTableWideSortMinWidth();
}

function objectTableWideSortMinWidth(): number {
	if (typeof document === "undefined") {
		return OBJECT_TABLE_WIDE_SORT_MIN_REM * DEFAULT_ROOT_FONT_SIZE;
	}
	const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
	return (
		OBJECT_TABLE_WIDE_SORT_MIN_REM *
		(Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : DEFAULT_ROOT_FONT_SIZE)
	);
}

function focusedObjectTableSortControl(controlOwnerId: string): FocusedObjectTableSortControl | undefined {
	const activeElement = document.activeElement;
	if (!(activeElement instanceof HTMLElement)) {
		return undefined;
	}
	return objectTableSortControlFromElement(activeElement, controlOwnerId);
}

function objectTableSortControlFromElement(
	element: HTMLElement,
	controlOwnerId: string,
): FocusedObjectTableSortControl | undefined {
	const control = element.closest<HTMLElement>("[data-object-table-sort-control]");
	if (!control || control.dataset.objectTableSortOwner !== controlOwnerId) {
		return undefined;
	}

	const kind = control.dataset.objectTableSortControl;
	if (kind !== "compact" && kind !== "compact-item" && kind !== "wide") {
		return undefined;
	}
	const column = control.dataset.objectTableSortColumn;
	return {
		column:
			column && (OBJECT_TABLE_SORT_COLUMN_SET as ReadonlySet<string>).has(column)
				? (column as ObjectTableSortColumn)
				: undefined,
		kind,
	};
}
