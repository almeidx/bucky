import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { ReactElement } from "react";
import { buildWorkspaceToolbarLoadStatusModel } from "./workspaceToolbarLoadStatusModel.js";
import type { WorkspaceToolbarLoadStatusProps } from "./workspaceTopBarTypes.js";

export function WorkspaceToolbarLoadStatus({
  filterText,
  page,
  visibleRowCount,
  onRequestLoadAll,
}: WorkspaceToolbarLoadStatusProps): ReactElement {
  const model = buildWorkspaceToolbarLoadStatusModel({ filterText, page, visibleRowCount });
  const loadAllAction = model.loadAllAction;

  return (
    <div className="toolbar-filter-status inline-flex min-w-0 items-center gap-2 text-muted-foreground">
      {model.filterScopeText && (
        <span className="filter-scope max-w-[210px] truncate text-xs">{model.filterScopeText}</span>
      )}
      {loadAllAction && (
        <Button
          aria-label={loadAllAction.ariaLabel}
          size="lg"
          title={loadAllAction.title}
          type="button"
          variant="outline"
          onClick={() => onRequestLoadAll(loadAllAction.reason)}
        >
          {loadAllAction.label}
        </Button>
      )}
      <span className="loaded-count inline-flex min-w-14 items-center justify-end gap-1.5 text-muted-foreground tabular-nums">
        {model.loading && <Spinner aria-label="Loading rows" />}
        {model.loadedCountText}
      </span>
    </div>
  );
}
