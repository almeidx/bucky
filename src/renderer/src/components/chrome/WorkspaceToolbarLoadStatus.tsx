import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Item, ItemActions } from "#components/ui/item";
import { Spinner } from "#components/ui/spinner";
import type { ReactElement } from "react";
import { useLoadAllRequest } from "../../state/requestLifecycleStore.js";
import { buildWorkspaceToolbarLoadStatusModel } from "./workspaceToolbarLoadStatusModel.js";
import type { WorkspaceToolbarLoadStatusProps } from "./workspaceTopBarTypes.js";

export function WorkspaceToolbarLoadStatus({
  filterText,
  page,
  visibleRowCount,
  onCancelLoadAll,
  onRequestLoadAll,
}: WorkspaceToolbarLoadStatusProps): ReactElement {
  const loadAllRequest = useLoadAllRequest();
  const model = buildWorkspaceToolbarLoadStatusModel({
    filterText,
    loadAllRequest,
    page,
    visibleRowCount,
  });
  const loadAllAction = model.loadAllAction;

  return (
    <Item className="w-auto min-w-0 flex-nowrap" size="xs">
      <ItemActions>
        {loadAllAction && (
          <Button
            aria-busy={loadAllAction.busy}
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
        )}
        <Badge aria-label={model.loadedCountAriaLabel} variant="secondary">
          {model.loadedCountText}
        </Badge>
      </ItemActions>
    </Item>
  );
}
