import { Fragment, type MouseEvent, type ReactElement, useEffect, useRef } from "react";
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
}

export function BrowserStatusBar({
  page,
  selectedRowCount,
  statusLocation,
  onCancelLoadAll,
  onCancelPageList,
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
  const restoreRefreshFocusRef = useRef(false);

  useEffect(() => {
    if (pageListRequest || !restoreRefreshFocusRef.current) {
      return;
    }
    restoreRefreshFocusRef.current = false;
    document.querySelector<HTMLElement>('[data-workspace-toolbar-control="refresh"]')?.focus();
  }, [pageListRequest]);

  function cancelPageList(event: MouseEvent<HTMLButtonElement>): void {
    restoreRefreshFocusRef.current =
      pageListRequest?.kind === "refresh" && document.activeElement === event.currentTarget;
    onCancelPageList();
  }

  return (
    <footer aria-label="Browser status" className="statusbar">
      <Separator />
      <Item className="statusbar-content min-w-0 flex-nowrap" size="xs">
        <ItemContent className="statusbar-group min-w-0 flex-row items-center">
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
                <ItemDescription className="min-w-0 truncate">{item.label}</ItemDescription>
              )}
            </Fragment>
          ))}
        </ItemContent>
        {(statusBar.pageListCancelButton || statusBar.loadAllCancelButton) && (
          <ItemActions>
            {statusBar.pageListCancelButton && (
              <Button
                aria-label={statusBar.pageListCancelButton.ariaLabel}
                disabled={statusBar.pageListCancelButton.disabled}
                onClick={cancelPageList}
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
                onClick={onCancelLoadAll}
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
        <ItemContent className="statusbar-context min-w-0 flex-none flex-row items-center justify-end">
          {statusBar.contextItems.map((item, index) => (
            <Fragment key={item.key}>
              {index > 0 && <Separator orientation="vertical" />}
              {item.key === "location" ? (
                <ItemDescription className="min-w-0 truncate">{item.label}</ItemDescription>
              ) : (
                <Badge variant="outline">{item.label}</Badge>
              )}
            </Fragment>
          ))}
        </ItemContent>
      </Item>
    </footer>
  );
}
