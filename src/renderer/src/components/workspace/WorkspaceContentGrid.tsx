import type { ReactElement } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "#components/ui/resizable";
import { BrowserPanel } from "../browser/shell/BrowserPanel.js";
import { InspectorPanel } from "../browser/details/InspectorPanel.js";
import { useWorkspaceInspectorOrientation } from "./useWorkspaceInspectorOrientation.js";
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
  const { containerRef, horizontalInspector } = useWorkspaceInspectorOrientation();
  const inspectorPanel = (
    <InspectorPanel
      bucket={tab?.bucket}
      connectionId={tab?.connectionId}
      details={inspector.details}
      inspectorOpen
      previewPending={inspector.previewPending}
      request={inspector.request}
      selectedRows={browser.selectedRows}
      {...actions.inspector}
    />
  );

  return (
    <ResizablePanelGroup
      className="content-grid"
      elementRef={containerRef}
      id="workspace-content"
      orientation={horizontalInspector ? "horizontal" : "vertical"}
    >
      <ResizablePanel
        className="h-full min-h-0"
        id="workspace-browser"
        minSize={horizontalInspector ? "56rem" : "45%"}
      >
        <BrowserPanel
          activeRowElementId={browser.activeRowElementId}
          canRefreshEmptyState={browser.canRefreshEmptyState}
          emptyState={browser.emptyState}
          emptyRefreshLabel={browser.emptyRefreshLabel}
          focusedRowId={browser.focusedVisibleRowId}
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
            defaultSize={horizontalInspector ? "374px" : "40%"}
            groupResizeBehavior="preserve-pixel-size"
            id="workspace-inspector"
            maxSize={horizontalInspector ? "50%" : "55%"}
            minSize={horizontalInspector ? "20rem" : "180px"}
          >
            {inspectorPanel}
          </ResizablePanel>
        </>
      ) : null}
    </ResizablePanelGroup>
  );
}
