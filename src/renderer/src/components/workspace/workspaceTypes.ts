import type { RefObject } from "react";
import type { BrowserPanelActions } from "../browser/shell/useBrowserPanelActions.js";
import type { InspectorPanelActions } from "../browser/details/useInspectorPanelActions.js";
import type { WorkspaceTopBarActions } from "../chrome/useWorkspaceTopBarActions.js";
import type { TransferActivityActions } from "../transfers/useTransferActivityActions.js";

export interface WorkspaceProps {
  actions: {
    browser: BrowserPanelActions;
    inspector: InspectorPanelActions;
    onDismissWarning(key: string): void;
    onToggleTransfers(): void;
    topBar: WorkspaceTopBarActions;
    transferActivity: TransferActivityActions;
  };
  refs: {
    filterInputRef: RefObject<HTMLInputElement | null>;
    pathInputRef: RefObject<HTMLInputElement | null>;
    tableRef: RefObject<HTMLDivElement | null>;
  };
}
