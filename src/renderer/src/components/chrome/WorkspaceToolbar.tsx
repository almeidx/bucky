import { ListFilter } from "lucide-react";
import type { ReactElement } from "react";
import { PathBar } from "../browser/shell/PathBar.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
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
    <div aria-label="Object browser" className="flex min-w-0 items-center gap-2" role="toolbar">
      <WorkspaceToolbarNavigationControls
        model={model}
        onNavigateHistory={onNavigateHistory}
        onNavigateUp={onNavigateUp}
        onRefresh={onRefresh}
        onUpload={onUpload}
      />
      <PathBar inputRef={pathInputRef} value={model.pathValue} onSubmit={onPathSubmit} />
      <FieldGroup className="bucket-filter w-[min(320px,28vw)] shrink-0">
        <Field>
          <FieldLabel className="sr-only" htmlFor="toolbar-loaded-row-filter">
            Filter loaded rows
          </FieldLabel>
          <InputGroup>
            <InputGroupInput
              aria-label="Toolbar filter loaded rows"
              id="toolbar-loaded-row-filter"
              ref={filterInputRef}
              value={model.filterText}
              onChange={(event) => onFilterTextChange(event.currentTarget.value)}
              placeholder="Filter loaded rows"
            />
            <InputGroupAddon>
              <ListFilter data-icon="inline-start" />
            </InputGroupAddon>
          </InputGroup>
        </Field>
      </FieldGroup>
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
