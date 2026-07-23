import type { ReactElement } from "react";
import { cn } from "../../lib/utils.js";
import { BrowserPanel } from "../browser/shell/BrowserPanel.js";
import { InspectorPanel } from "../browser/details/InspectorPanel.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceContentGridProps {
  actions: Pick<WorkspaceProps["actions"], "browser" | "inspector">;
  browser: WorkspaceProps["browser"];
  inspector: WorkspaceProps["inspector"];
  inspectorOpen: WorkspaceProps["layout"]["inspectorOpen"];
  page: WorkspaceProps["page"];
  refs: Pick<WorkspaceProps["refs"], "tableRef">;
  tab: WorkspaceProps["tab"];
}

export function WorkspaceContentGrid({
  actions,
  browser,
  inspector,
  inspectorOpen,
  page,
  refs,
  tab,
}: WorkspaceContentGridProps): ReactElement {
  return (
    <div className={cn("content-grid", !inspectorOpen && "inspector-closed")}>
      <BrowserPanel
        activeRowElementId={browser.activeRowElementId}
        canRefreshEmptyState={browser.canRefreshEmptyState}
        emptyRefreshLabel={browser.emptyRefreshLabel}
        focusedTableRef={refs.tableRef}
        loadAllRequest={browser.loadAllRequest}
        page={page}
        pageListRequest={browser.pageListRequest}
        rows={browser.visibleRows}
        selectedRowCount={browser.selectedRows.length}
        selectedRowIds={browser.selectedRowIdSet}
        statusLocation={browser.browserStatusLocation}
        tableSort={browser.tableSort}
        {...actions.browser}
      />

      <InspectorPanel
        bucket={tab?.bucket}
        details={inspector.details}
        inspectorOpen={inspectorOpen}
        previewPending={inspector.previewPending}
        selectedRows={browser.selectedRows}
        {...actions.inspector}
      />
    </div>
  );
}
