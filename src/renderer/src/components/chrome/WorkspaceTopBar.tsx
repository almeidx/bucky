import type { ReactElement } from "react";
import { Separator } from "../ui/separator.js";
import { SidebarTrigger, useSidebar } from "../ui/sidebar.js";
import { WorkspaceTabStrip } from "./WorkspaceTabStrip.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import type { WorkspaceTopBarProps } from "./workspaceTopBarTypes.js";

export type { WorkspaceTopBarProps } from "./workspaceTopBarTypes.js";

export function WorkspaceTopBar({
  activeTab,
  activatingTabId,
  creatingNewTab,
  filterInputRef,
  inspectorOpen,
  page,
  pageListRequest,
  pathInputRef,
  tabs,
  transferDrawerOpen,
  visibleRowCount,
  onCloseTab,
  onCloseTabAuxClick,
  onFilterTextChange,
  onNavigateHistory,
  onNavigateUp,
  onNewFolder,
  onNewTextFile,
  onNewTab,
  onOpenDiagnostics,
  onPathSubmit,
  onRefresh,
  onRequestLoadAll,
  onToggleInspector,
  onToggleTransfers,
  onUpload,
}: WorkspaceTopBarProps): ReactElement {
  return (
    <div className="row-start-1">
      <header aria-label="Workspace controls" className="grid gap-2 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <WorkspaceSidebarTrigger />
          <WorkspaceTabStrip
            activeTab={activeTab}
            activatingTabId={activatingTabId}
            creatingNewTab={creatingNewTab}
            tabs={tabs}
            onCloseTab={onCloseTab}
            onCloseTabAuxClick={onCloseTabAuxClick}
            onNewTab={onNewTab}
          />
        </div>
        <WorkspaceToolbar
          activeTab={activeTab}
          filterInputRef={filterInputRef}
          inspectorOpen={inspectorOpen}
          page={page}
          pageListRequest={pageListRequest}
          pathInputRef={pathInputRef}
          transferDrawerOpen={transferDrawerOpen}
          visibleRowCount={visibleRowCount}
          onFilterTextChange={onFilterTextChange}
          onNavigateHistory={onNavigateHistory}
          onNavigateUp={onNavigateUp}
          onNewFolder={onNewFolder}
          onNewTextFile={onNewTextFile}
          onOpenDiagnostics={onOpenDiagnostics}
          onPathSubmit={onPathSubmit}
          onRefresh={onRefresh}
          onRequestLoadAll={onRequestLoadAll}
          onToggleInspector={onToggleInspector}
          onToggleTransfers={onToggleTransfers}
          onUpload={onUpload}
        />
      </header>
      <Separator />
    </div>
  );
}

function WorkspaceSidebarTrigger(): ReactElement {
  const { open, setOpen } = useSidebar();

  return <SidebarTrigger className="shrink-0" onClick={() => setOpen(!open)} />;
}
