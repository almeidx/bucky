import type { ReactElement } from "react";
import { WorkspaceTabStrip } from "./WorkspaceTabStrip.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import type { WorkspaceTopBarProps } from "./workspaceTopBarTypes.js";

export type { WorkspaceTopBarProps } from "./workspaceTopBarTypes.js";

export function WorkspaceTopBar({
  activeTab,
  filterInputRef,
  inspectorOpen,
  page,
  pathInputRef,
  tabs,
  transferDrawerOpen,
  visibleRowCount,
  onActivateTab,
  onCloseTab,
  onCloseTabAuxClick,
  onFilterTextChange,
  onNavigateHistory,
  onNavigateUp,
  onNewTab,
  onPathSubmit,
  onRefresh,
  onRequestLoadAll,
  onToggleInspector,
  onToggleTransfers,
  onUpload,
}: WorkspaceTopBarProps): ReactElement {
  return (
    <header className="topbar row-start-1 grid gap-2 border-b bg-background px-3.5 py-2.5">
      <WorkspaceTabStrip
        activeTab={activeTab}
        tabs={tabs}
        onActivateTab={onActivateTab}
        onCloseTab={onCloseTab}
        onCloseTabAuxClick={onCloseTabAuxClick}
        onNewTab={onNewTab}
      />
      <WorkspaceToolbar
        activeTab={activeTab}
        filterInputRef={filterInputRef}
        inspectorOpen={inspectorOpen}
        page={page}
        pathInputRef={pathInputRef}
        transferDrawerOpen={transferDrawerOpen}
        visibleRowCount={visibleRowCount}
        onFilterTextChange={onFilterTextChange}
        onNavigateHistory={onNavigateHistory}
        onNavigateUp={onNavigateUp}
        onPathSubmit={onPathSubmit}
        onRefresh={onRefresh}
        onRequestLoadAll={onRequestLoadAll}
        onToggleInspector={onToggleInspector}
        onToggleTransfers={onToggleTransfers}
        onUpload={onUpload}
      />
    </header>
  );
}
