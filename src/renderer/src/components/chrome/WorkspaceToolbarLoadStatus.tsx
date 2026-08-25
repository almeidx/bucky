import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import type { ReactElement } from "react";
import { useLoadAllRequest } from "../../state/requestLifecycleStore.js";
import { buildWorkspaceToolbarLoadStatusModel } from "./workspaceToolbarLoadStatusModel.js";
import type { WorkspaceToolbarLoadStatusProps } from "./workspaceTopBarTypes.js";

const FILTER_SCOPE_DESCRIPTION_ID = "toolbar-load-all-filter-scope";

export function WorkspaceToolbarLoadStatus({
  filterText,
  page,
  onCancelLoadAll,
  onRequestLoadAll,
}: WorkspaceToolbarLoadStatusProps): ReactElement | null {
  const loadAllRequest = useLoadAllRequest();
  const model = buildWorkspaceToolbarLoadStatusModel({ filterText, loadAllRequest, page });
  const loadAllAction = model.loadAllAction;
  if (!loadAllAction) {
    return null;
  }

  const button = (
    <Button
      aria-busy={loadAllAction.busy}
      aria-describedby={
        loadAllAction.kind === "request" && loadAllAction.description
          ? FILTER_SCOPE_DESCRIPTION_ID
          : undefined
      }
      aria-label={loadAllAction.ariaLabel}
      className="aria-disabled:opacity-50"
      disabled={loadAllAction.disabled}
      focusableWhenDisabled
      size="lg"
      type="button"
      variant="outline"
      onClick={() => {
        if (loadAllAction.kind === "cancel") {
          onCancelLoadAll();
        } else {
          onRequestLoadAll(loadAllAction.reason);
        }
      }}
    >
      {loadAllAction.busy && <Spinner aria-hidden="true" data-icon="inline-start" />}
      {loadAllAction.label}
    </Button>
  );

  return (
    <>
      {loadAllAction.kind === "request" && loadAllAction.description && (
        <span className="sr-only" id={FILTER_SCOPE_DESCRIPTION_ID}>
          {loadAllAction.description}
        </span>
      )}
      <Tooltip>
        <TooltipTrigger render={button} />
        {loadAllAction.kind === "request" && <TooltipContent>{loadAllAction.title}</TooltipContent>}
      </Tooltip>
    </>
  );
}
