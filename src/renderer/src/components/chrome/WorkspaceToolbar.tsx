import { ListFilter } from "lucide-react";
import type { ReactElement } from "react";
import { PathBar } from "../browser/shell/PathBar.js";
import { Input } from "../ui/input.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";
import { WorkspaceToolbarNavigationControls } from "./WorkspaceToolbarNavigationControls.js";
import { WorkspaceToolbarViewControls } from "./WorkspaceToolbarViewControls.js";
import { buildWorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

export function WorkspaceToolbar({
  activeTab,
  filterInputRef,
  inspectorOpen,
  page,
  pathInputRef,
  transferDrawerOpen,
  visibleRowCount,
  onFilterTextChange,
  onNavigateHistory,
  onNavigateUp,
  onPathSubmit,
  onRefresh,
  onRequestLoadAll,
  onToggleInspector,
  onToggleTransfers,
  onUpload,
}: WorkspaceToolbarProps): ReactElement {
  const model = buildWorkspaceToolbarModel({ activeTab, inspectorOpen, transferDrawerOpen });

  return (
    <div className="toolbar">
      <WorkspaceToolbarNavigationControls
        model={model}
        onNavigateHistory={onNavigateHistory}
        onNavigateUp={onNavigateUp}
        onRefresh={onRefresh}
        onUpload={onUpload}
      />
      <PathBar inputRef={pathInputRef} value={model.pathValue} onSubmit={onPathSubmit} />
      <label className="bucket-filter" htmlFor="toolbar-loaded-row-filter">
        <ListFilter />
        <Input
          aria-label="Toolbar filter loaded rows"
          className="h-full border-0 bg-transparent px-0 py-0 shadow-none focus-visible:border-transparent focus-visible:ring-0"
          id="toolbar-loaded-row-filter"
          ref={filterInputRef}
          value={model.filterText}
          onChange={(event) => onFilterTextChange(event.currentTarget.value)}
          placeholder="Filter loaded rows"
        />
      </label>
      <WorkspaceToolbarLoadStatus
        filterText={model.filterText}
        page={page}
        visibleRowCount={visibleRowCount}
        onRequestLoadAll={onRequestLoadAll}
      />
      <WorkspaceToolbarViewControls
        model={model}
        onToggleInspector={onToggleInspector}
        onToggleTransfers={onToggleTransfers}
      />
    </div>
  );
}
