import { type ReactElement, useEffect, useRef } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import { objectTableRef } from "../../app/focusTargets.js";
import { useObjectPageState } from "../../state/objectPageStore.js";
import { isResolvingFieldDirectJumpObjectPage } from "../listing/direct-jump/directJump.js";
import type { ObjectTableSortState } from "../listing/object-table/objectTableTypes.js";
import { refreshActivePrefix } from "../listing/panel/browserPanelActions.js";
import type { BrowserEmptyStateModel } from "../listing/panel/useBrowserViewModel.js";
import { BrowserStatusBar } from "./BrowserStatusBar.js";
import { ObjectTable } from "./ObjectTable.js";

interface BrowserPanelProps {
	activeRowElementId?: string;
	canRefreshEmptyState: boolean;
	emptyState: BrowserEmptyStateModel;
	emptyRefreshLabel: string;
	navigationRowId?: string;
	rows: ObjectRow[];
	selectedRowCount: number;
	selectedRowIds: ReadonlySet<string>;
	statusLocation?: string;
	tableSort?: ObjectTableSortState;
}

export function BrowserPanel({
	activeRowElementId,
	canRefreshEmptyState,
	emptyState,
	emptyRefreshLabel,
	navigationRowId,
	rows,
	selectedRowCount,
	selectedRowIds,
	statusLocation,
	tableSort,
}: BrowserPanelProps): ReactElement {
	const page = useObjectPageState();
	const resolvingDirectJump = isResolvingFieldDirectJumpObjectPage(page);
	const restoreTableFocusRef = useRef(false);

	useEffect(() => {
		if (page.loading || !restoreTableFocusRef.current) {
			return;
		}
		restoreTableFocusRef.current = false;
		if (page.rows.length > 0) {
			objectTableRef.current?.querySelector<HTMLElement>('[role="grid"]')?.focus();
		}
	}, [page.loading, page.rows.length]);

	function refreshEmptyState(): void {
		restoreTableFocusRef.current = true;
		refreshActivePrefix();
	}

	return (
		<section className="browser-panel" data-object-shortcut-scope>
			<ObjectTable
				activeRowElementId={activeRowElementId}
				canRefreshEmptyState={canRefreshEmptyState}
				emptyState={emptyState}
				emptyRefreshLabel={emptyRefreshLabel}
				loading={page.loading && !resolvingDirectJump}
				navigationRowId={navigationRowId}
				rows={rows}
				selectedRowIds={selectedRowIds}
				sort={tableSort}
				onRefresh={refreshEmptyState}
			/>
			<BrowserStatusBar page={page} selectedRowCount={selectedRowCount} statusLocation={statusLocation} />
		</section>
	);
}
