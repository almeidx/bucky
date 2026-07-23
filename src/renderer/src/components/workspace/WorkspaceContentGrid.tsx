import type { ReactElement } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "#components/ui/resizable";
import { Separator } from "#components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#components/ui/sheet";
import { BrowserPanel } from "../browser/shell/BrowserPanel.js";
import { InspectorPanel } from "../browser/details/InspectorPanel.js";
import { useInlineWorkspaceInspector } from "./useInlineWorkspaceInspector.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceContentGridProps {
  actions: Pick<WorkspaceProps["actions"], "browser" | "inspector">;
  browser: WorkspaceProps["browser"];
  inspector: WorkspaceProps["inspector"];
  inspectorOpen: WorkspaceProps["layout"]["inspectorOpen"];
  modalOverlayOpen: WorkspaceProps["inspector"]["modalOverlayOpen"];
  page: WorkspaceProps["page"];
  refs: Pick<WorkspaceProps["refs"], "tableRef">;
  tab: WorkspaceProps["tab"];
  onToggleInspector: WorkspaceProps["actions"]["topBar"]["onToggleInspector"];
}

export function WorkspaceContentGrid({
  actions,
  browser,
  inspector,
  inspectorOpen,
  modalOverlayOpen,
  page,
  refs,
  tab,
  onToggleInspector,
}: WorkspaceContentGridProps): ReactElement {
  const inlineInspector = useInlineWorkspaceInspector();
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
    <>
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
        {inlineInspector && inspectorOpen ? (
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
              {inspectorPanel}
            </ResizablePanel>
          </>
        ) : null}
      </ResizablePanelGroup>
      {!inlineInspector && !modalOverlayOpen && (
        <Sheet
          open={inspectorOpen}
          onOpenChange={(open) => {
            if (open !== inspectorOpen) {
              onToggleInspector();
            }
          }}
        >
          <SheetContent id="workspace-inspector-sheet" side="right">
            <SheetHeader className="pr-12">
              <SheetTitle>Object details</SheetTitle>
              <SheetDescription className="sr-only">
                Inspect and act on the current object selection.
              </SheetDescription>
            </SheetHeader>
            <Separator />
            {inspectorPanel}
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
