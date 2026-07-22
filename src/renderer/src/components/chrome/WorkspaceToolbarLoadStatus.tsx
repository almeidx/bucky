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
    <div className="toolbar-filter-status">
      {model.filterScopeText && <span className="filter-scope">{model.filterScopeText}</span>}
      {loadAllAction && (
        <Button
          aria-label={loadAllAction.ariaLabel}
          size="lg"
          title={loadAllAction.title}
          variant="outline"
          onClick={() => onRequestLoadAll(loadAllAction.reason)}
        >
          {loadAllAction.label}
        </Button>
      )}
      <span className="loaded-count">
        {model.loading && <Spinner aria-label="Loading rows" />}
        {model.loadedCountText}
      </span>
    </div>
  );
}
