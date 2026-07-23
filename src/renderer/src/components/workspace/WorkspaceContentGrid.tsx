import type { ReactElement } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "#components/ui/resizable";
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
    <ResizablePanelGroup className="content-grid" id="workspace-content" orientation="horizontal">
      <ResizablePanel className="h-full min-h-0" id="workspace-browser" minSize="40%">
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
      </ResizablePanel>
      {inspectorOpen ? (
        <>
          <ResizableHandle
            aria-label="Resize inspector"
            id="workspace-inspector-handle"
            withHandle
          />
          <ResizablePanel
            className="h-full min-h-0"
            defaultSize="374px"
            groupResizeBehavior="preserve-pixel-size"
            id="workspace-inspector"
            maxSize="50%"
            minSize="280px"
          >
            <InspectorPanel
              bucket={tab?.bucket}
              details={inspector.details}
              inspectorOpen
              previewPending={inspector.previewPending}
              selectedRows={browser.selectedRows}
              {...actions.inspector}
            />
          </ResizablePanel>
        </>
      ) : null}
    </ResizablePanelGroup>
  );
}
