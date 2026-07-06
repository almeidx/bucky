import type { ReactElement } from "react";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../../state/requestLifecycleStore.js";
import { AppButton } from "../../ui/AppButton.js";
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
      <span className="statusbar-group">
        {statusBar.summaryItems.map((item) => (
          <span key={item.key}>{item.label}</span>
        ))}
      </span>
      {statusBar.pageListCancelButton && (
        <AppButton
          aria-label={statusBar.pageListCancelButton.ariaLabel}
          className="min-h-[22px] px-2 py-0.5"
          disabled={statusBar.pageListCancelButton.disabled}
          onClick={onCancelPageList}
          type="button"
        >
          {statusBar.pageListCancelButton.label}
        </AppButton>
      )}
      {statusBar.loadAllCancelButton && (
        <AppButton
          aria-label={statusBar.loadAllCancelButton.ariaLabel}
          className="min-h-[22px] px-2 py-0.5"
          disabled={statusBar.loadAllCancelButton.disabled}
          onClick={onCancelLoadAll}
          type="button"
        >
          {statusBar.loadAllCancelButton.label}
        </AppButton>
      )}
      <span className="statusbar-group statusbar-context">
        {statusBar.contextItems.map((item) => (
          <span key={item.key}>{item.label}</span>
        ))}
      </span>
    </footer>
  );
}
