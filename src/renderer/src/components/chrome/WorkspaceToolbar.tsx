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
    <div
      aria-label="Object browser"
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 xl:grid-cols-[auto_minmax(0,1fr)_minmax(200px,320px)_auto_auto]"
      role="toolbar"
    >
      <div className="flex shrink-0 items-center gap-2">
        <WorkspaceToolbarNavigationControls
          model={model}
          onNavigateHistory={onNavigateHistory}
          onNavigateUp={onNavigateUp}
          onRefresh={onRefresh}
          onUpload={onUpload}
        />
      </div>
      <PathBar inputRef={pathInputRef} value={model.pathValue} onSubmit={onPathSubmit} />
      <div className="col-span-2 grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 xl:contents">
        <FieldGroup className="bucket-filter min-w-0">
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
    </div>
  );
}
