import { Fragment, type ReactElement } from "react";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../../state/requestLifecycleStore.js";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription } from "#components/ui/item";
import { Separator } from "#components/ui/separator";
import { Spinner } from "#components/ui/spinner";
import { buildBrowserStatusBarModel } from "./browserStatusBarModel.js";

interface BrowserStatusBarProps {
  loadAllRequest?: LoadAllRequestState;
  page: ObjectPageState;
  pageListRequest?: PageListRequestState;
  selectedRowCount: number;
  statusLocation?: string;
  onCancelLoadAll(): void;
  onCancelPageList(): void;
}

export function BrowserStatusBar({
  loadAllRequest,
  page,
  pageListRequest,
  selectedRowCount,
  statusLocation,
  onCancelLoadAll,
  onCancelPageList,
}: BrowserStatusBarProps): ReactElement {
  const statusBar = buildBrowserStatusBarModel({
    loadAllRequest,
    page,
    pageListRequest,
    selectedRowCount,
    statusLocation,
  });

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
              ) : (
                <ItemDescription
                  aria-live={item.key === "status" ? "polite" : undefined}
                  className="min-w-0 truncate"
                >
                  {item.label}
                </ItemDescription>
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
                onClick={onCancelPageList}
                size="xs"
                type="button"
                variant="outline"
              >
                {statusBar.pageListCancelButton.disabled && <Spinner data-icon="inline-start" />}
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
                {statusBar.loadAllCancelButton.disabled && <Spinner data-icon="inline-start" />}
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
