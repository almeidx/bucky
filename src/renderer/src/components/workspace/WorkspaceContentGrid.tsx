import type { ReactElement } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "#components/ui/resizable";
import { useObjectPageState } from "../../state/objectPageStore.js";
import {
  useRendererActiveTab,
  useRendererInspectorOpen,
} from "../../state/rendererSnapshotStore.js";
import { BrowserPanel } from "../browser/shell/BrowserPanel.js";
import { InspectorPanel } from "../browser/details/InspectorPanel.js";
import { useBrowserViewModel } from "../browser/shell/useBrowserViewModel.js";
import { useWorkspaceInspectorOrientation } from "./useWorkspaceInspectorOrientation.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceContentGridProps {
  actions: Pick<WorkspaceProps["actions"], "browser" | "inspector">;
  refs: Pick<WorkspaceProps["refs"], "tableRef">;
}

export function WorkspaceContentGrid({ actions, refs }: WorkspaceContentGridProps): ReactElement {
  const browser = useBrowserViewModel();
  const inspectorOpen = useRendererInspectorOpen();
  const page = useObjectPageState();
  const tab = useRendererActiveTab();
  const { containerRef, horizontalInspector } = useWorkspaceInspectorOrientation();
  const inspectorPanel = (
    <InspectorPanel
      bucket={tab?.bucket}
      connectionId={tab?.connectionId}
      inspectorOpen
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
          page={page}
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
            defaultSize={horizontalInspector ? "374px" : "36%"}
            groupResizeBehavior="preserve-pixel-size"
            id="workspace-inspector"
            maxSize={horizontalInspector ? "45%" : "48%"}
            minSize={horizontalInspector ? "20rem" : "180px"}
          >
            {inspectorPanel}
          </ResizablePanel>
        </>
      ) : null}
    </ResizablePanelGroup>
  );
}
