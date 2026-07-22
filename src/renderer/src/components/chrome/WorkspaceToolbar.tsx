import { ListFilter } from "lucide-react";
import type { ReactElement } from "react";
import { PathBar } from "../browser/shell/PathBar.js";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group.js";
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
    <div className="toolbar flex min-w-0 items-center gap-2">
      <WorkspaceToolbarNavigationControls
        model={model}
        onNavigateHistory={onNavigateHistory}
        onNavigateUp={onNavigateUp}
        onRefresh={onRefresh}
        onUpload={onUpload}
      />
      <PathBar inputRef={pathInputRef} value={model.pathValue} onSubmit={onPathSubmit} />
      <div className="bucket-filter w-[min(320px,28vw)] shrink-0">
        <InputGroup className="h-[38px]">
          <InputGroupInput
            aria-label="Toolbar filter loaded rows"
            id="toolbar-loaded-row-filter"
            ref={filterInputRef}
            value={model.filterText}
            onChange={(event) => onFilterTextChange(event.currentTarget.value)}
            placeholder="Filter loaded rows"
          />
          <InputGroupAddon>
            <ListFilter />
          </InputGroupAddon>
        </InputGroup>
      </div>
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
