import { Fragment, type MouseEvent, type ReactElement } from "react";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import { useLoadAllRequest, usePageListRequest } from "../../../state/requestLifecycleStore.js";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription } from "#components/ui/item";
import { Separator } from "#components/ui/separator";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { buildBrowserStatusBarModel } from "./browserStatusBarModel.js";

interface BrowserStatusBarProps {
  page: ObjectPageState;
  selectedRowCount: number;
  statusLocation?: string;
  onCancelLoadAll(): void;
  onCancelPageList(): void;
  onRestoreTableFocus(): void;
  onRetryNextPage(): void;
}

export function BrowserStatusBar({
  page,
  selectedRowCount,
  statusLocation,
  onCancelLoadAll,
  onCancelPageList,
  onRestoreTableFocus,
  onRetryNextPage,
}: BrowserStatusBarProps): ReactElement {
  const loadAllRequest = useLoadAllRequest();
  const pageListRequest = usePageListRequest();
  const statusBar = buildBrowserStatusBarModel({
    loadAllRequest,
    page,
    pageListRequest,
    selectedRowCount,
    statusLocation,
  });
  return (
    <footer aria-label="Browser status" className="statusbar">
      {statusBar.announcement && (
        <output aria-atomic="true" aria-live="polite" className="sr-only">
          {statusBar.announcement}
        </output>
      )}
      <Separator />
      <Item className="statusbar-content min-w-0 lg:flex-nowrap" size="xs">
        <ItemContent className="statusbar-group min-w-0 basis-full! flex-row items-center lg:basis-auto!">
          {statusBar.summaryItems.map((item, index) => (
            <Fragment key={item.key}>
              {index > 0 && <Separator orientation="vertical" />}
              {item.key === "selection" ? (
                <Badge
                  aria-atomic="true"
                  aria-live="polite"
                  variant={selectedRowCount > 0 ? "secondary" : "outline"}
                >
                  {item.label}
                </Badge>
              ) : item.key === "status" ? (
                <Tooltip>
                  <TooltipTrigger
                    data-slot="item-description"
                    render={
                      <ItemDescription
                        aria-atomic="true"
                        aria-live="polite"
                        className="min-w-0 truncate"
                      />
                    }
                  >
                    {item.label}
                  </TooltipTrigger>
                  <TooltipContent>{item.label}</TooltipContent>
                </Tooltip>
              ) : (
                <ItemDescription
                  aria-atomic={item.key === "status" ? "true" : undefined}
                  aria-live={item.key === "status" ? "polite" : undefined}
                  className="min-w-0 truncate"
                >
                  {item.label}
                </ItemDescription>
              )}
            </Fragment>
          ))}
        </ItemContent>
        {(statusBar.pageListCancelButton ||
          statusBar.loadAllCancelButton ||
          statusBar.retryNextPageButton) && (
          <ItemActions className="shrink-0">
            {statusBar.retryNextPageButton && (
              <Button
                aria-label={statusBar.retryNextPageButton.ariaLabel}
                onClick={(event) =>
                  activateStatusAction(event, onRetryNextPage, onRestoreTableFocus)
                }
                size="xs"
                type="button"
                variant="outline"
              >
                {statusBar.retryNextPageButton.label}
              </Button>
            )}
            {statusBar.pageListCancelButton && (
              <Button
                aria-label={statusBar.pageListCancelButton.ariaLabel}
                disabled={statusBar.pageListCancelButton.disabled}
                onClick={(event) =>
                  activateStatusAction(event, onCancelPageList, onRestoreTableFocus)
                }
                size="xs"
                type="button"
                variant="outline"
              >
                {statusBar.pageListCancelButton.disabled && (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                )}
                {statusBar.pageListCancelButton.label}
              </Button>
            )}
            {statusBar.loadAllCancelButton && (
              <Button
                aria-label={statusBar.loadAllCancelButton.ariaLabel}
                disabled={statusBar.loadAllCancelButton.disabled}
                onClick={(event) =>
                  activateStatusAction(event, onCancelLoadAll, onRestoreTableFocus)
                }
                size="xs"
                type="button"
                variant="outline"
              >
                {statusBar.loadAllCancelButton.disabled && (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                )}
                {statusBar.loadAllCancelButton.label}
              </Button>
            )}
          </ItemActions>
        )}
        <ItemContent className="statusbar-context ml-auto min-w-0 flex-row items-center justify-end">
          {statusBar.contextItems.map((item, index) => (
            <Fragment key={item.key}>
              {index > 0 && <Separator orientation="vertical" />}
              {item.key === "location" ? (
                <ItemDescription className="min-w-0 truncate">{item.label}</ItemDescription>
              ) : (
                <Badge variant={item.variant ?? "outline"}>
                  {item.busy && <Spinner aria-hidden="true" data-icon="inline-start" />}
                  {item.label}
                </Badge>
              )}
            </Fragment>
          ))}
        </ItemContent>
      </Item>
    </footer>
  );
}

function activateStatusAction(
  event: MouseEvent<HTMLButtonElement>,
  action: () => void,
  onRestoreTableFocus: () => void,
): void {
  action();
  if (event.detail === 0) {
    onRestoreTableFocus();
  }
}
