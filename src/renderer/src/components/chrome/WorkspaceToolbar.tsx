import { ListFilter, X } from "lucide-react";
import { type ReactElement, useRef } from "react";
import { cn } from "../../lib/utils.js";
import { setFilterDraft, useFilterDraftValue } from "../../state/filterDraftStore.js";
import { PathBar } from "../browser/shell/PathBar.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../ui/input-group.js";
import { WorkspaceToolbarActionsMenu } from "./WorkspaceToolbarActionsMenu.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";
import { WorkspaceToolbarNavigationControls } from "./WorkspaceToolbarNavigationControls.js";
import { WorkspaceToolbarViewControls } from "./WorkspaceToolbarViewControls.js";
import { useWorkspaceToolbarLayout } from "./useWorkspaceToolbarLayout.js";
import { buildWorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

export function WorkspaceToolbar({
  activeTab,
  filterInputRef,
  inspectorOpen,
  page,
  pageListRequest,
  pathInputRef,
  transferDrawerOpen,
  onFilterTextChange,
  onNavigateHistory,
  onNavigateUp,
  onNewFolder,
  onNewTextFile,
  onOpenDiagnostics,
  onPathSubmit,
  onRefresh,
  onCancelLoadAll,
  onRequestLoadAll,
  onToggleInspector,
  onToggleTransfers,
  onUpload,
}: WorkspaceToolbarProps): ReactElement {
  const model = buildWorkspaceToolbarModel({
    activeTab,
    inspectorOpen,
    pageListRequest,
    transferDrawerOpen,
  });
  const draftValue = useFilterDraftValue(activeTab?.id);
  const filterText = draftValue ?? model.filterText;
  const { compact, toolbarRef } = useWorkspaceToolbarLayout();
  const fallbackFilterInputRef = useRef<HTMLInputElement>(null);
  const resolvedFilterInputRef = filterInputRef ?? fallbackFilterInputRef;

  function clearFilter(): void {
    if (activeTab) {
      setFilterDraft(activeTab.id, "");
    }
    onFilterTextChange("");
    resolvedFilterInputRef.current?.focus();
  }

  function changeFilter(value: string): void {
    if (activeTab) {
      setFilterDraft(activeTab.id, value);
    }
    onFilterTextChange(value);
  }

  return (
    <div
      aria-label="Object browser"
      className={cn(
        "grid min-w-0 items-start gap-2",
        compact
          ? "grid-cols-[auto_minmax(0,1fr)_auto]"
          : "grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_minmax(0,1fr)_minmax(200px,320px)_auto_auto]",
      )}
      data-layout={compact ? "compact" : "wide"}
      ref={toolbarRef}
      role="toolbar"
    >
      <div className="flex shrink-0 items-center gap-2">
        <WorkspaceToolbarNavigationControls
          model={model}
          onNavigateHistory={onNavigateHistory}
          onNavigateUp={onNavigateUp}
          onNewFolder={onNewFolder}
          onNewTextFile={onNewTextFile}
          onRefresh={onRefresh}
          onUpload={onUpload}
          showSecondaryActions={!compact}
        />
      </div>
      <div className={cn("min-w-0 pr-0.5 xl:pr-0", compact && "col-span-3 row-start-2")}>
        <PathBar
          contextKey={model.pathContextKey}
          inputRef={pathInputRef}
          value={model.pathValue}
          onSubmit={onPathSubmit}
        />
      </div>
      {compact && (
        <div className="col-start-3 row-start-1">
          <WorkspaceToolbarActionsMenu
            model={model}
            onOpenDiagnostics={onOpenDiagnostics}
            onNewFolder={onNewFolder}
            onNewTextFile={onNewTextFile}
            onToggleInspector={onToggleInspector}
            onToggleTransfers={onToggleTransfers}
            onUpload={onUpload}
          />
        </div>
      )}
      <div
        className={cn(
          "grid min-w-0 items-center gap-2",
          compact
            ? "col-span-3 row-start-3 grid-cols-1 min-[640px]:grid-cols-[minmax(0,1fr)_auto]"
            : "col-span-2 grid-cols-[minmax(0,1fr)_auto_auto] xl:contents",
        )}
      >
        <FieldGroup className="bucket-filter min-w-0">
          <Field>
            <FieldLabel className="sr-only" htmlFor="toolbar-loaded-row-filter">
              Filter loaded rows
            </FieldLabel>
            <InputGroup className="h-8">
              <InputGroupInput
                aria-label="Toolbar filter loaded rows"
                id="toolbar-loaded-row-filter"
                ref={resolvedFilterInputRef}
                value={filterText}
                onChange={(event) => changeFilter(event.currentTarget.value)}
                placeholder="Filter loaded rows"
              />
              <InputGroupAddon>
                <ListFilter data-icon="inline-start" />
              </InputGroupAddon>
              {filterText.length > 0 && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    aria-label="Clear loaded rows filter"
                    size="icon-xs"
                    onClick={clearFilter}
                  >
                    <X data-icon="inline-start" />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
          </Field>
        </FieldGroup>
        <WorkspaceToolbarLoadStatus
          filterText={filterText}
          page={page}
          onCancelLoadAll={onCancelLoadAll}
          onRequestLoadAll={onRequestLoadAll}
        />
        {!compact && (
          <WorkspaceToolbarViewControls
            model={model}
            onOpenDiagnostics={onOpenDiagnostics}
            onToggleInspector={onToggleInspector}
            onToggleTransfers={onToggleTransfers}
          />
        )}
      </div>
    </div>
  );
}
