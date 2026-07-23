import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription } from "#components/ui/item";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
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
    <Item className="w-auto min-w-0 flex-nowrap" size="xs">
      {model.filterScopeText && (
        <ItemContent className="min-w-0">
          <ItemDescription className="max-w-[210px] truncate">
            {model.filterScopeText}
          </ItemDescription>
        </ItemContent>
      )}
      <ItemActions>
        {loadAllAction && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={loadAllAction.ariaLabel}
                  size="lg"
                  type="button"
                  variant="outline"
                  onClick={() => onRequestLoadAll(loadAllAction.reason)}
                />
              }
            >
              {loadAllAction.label}
            </TooltipTrigger>
            <TooltipContent>{loadAllAction.title}</TooltipContent>
          </Tooltip>
        )}
        <Badge aria-live="polite" variant="secondary">
          {model.loading && <Spinner aria-label="Loading rows" data-icon="inline-start" />}
          {model.loadedCountText}
        </Badge>
      </ItemActions>
    </Item>
  );
}
