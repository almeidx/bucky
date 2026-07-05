import { Loader2 } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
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
        <AppButton
          aria-label={loadAllAction.ariaLabel}
          className="h-8 px-2.5 py-0 whitespace-nowrap"
          title={loadAllAction.title}
          onClick={() => onRequestLoadAll(loadAllAction.reason)}
        >
          {loadAllAction.label}
        </AppButton>
      )}
      <span className="loaded-count">
        {model.loading && <Loader2 className="spin" />}
        {model.loadedCountText}
      </span>
    </div>
  );
}
