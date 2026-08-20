import type {
  BrowseTabState,
  BucketSummary,
  ConnectionId,
  ObjectRow,
} from "../../../../../shared/types.js";
import type { ConnectionDialogSource, DialogSource } from "../../../state/dialogSources.js";
import type { BrowserNavigationStateActions } from "./browserNavigationState.js";
import type { BrowserNavigationDirection } from "./browserHistoryNavigationTargets.js";

export interface BrowserNavigationActions {
  navigateHistory(direction: BrowserNavigationDirection): Promise<void>;
  navigateUp(): Promise<void>;
  openFolderInNewTab(row: ObjectRow): Promise<void>;
  openRow(row: ObjectRow): Promise<void>;
}

export interface BrowserNavigationActionsOptions {
  cleanupActions: {
    clearBrowserSelection(): void;
  };
  latestActiveTab(): BrowseTabState | undefined;
  loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status?: BucketSummary["status"],
    options?: { showErrorNotice?: boolean; source?: ConnectionDialogSource },
  ): Promise<void>;
  loadInspector(key: string, includeTags?: boolean): Promise<void>;
  navigationStateActions: BrowserNavigationStateActions;
  refreshPrefix(
    tab: BrowseTabState,
    options?: { source?: DialogSource; staleStatus?: string },
  ): Promise<void>;
}
