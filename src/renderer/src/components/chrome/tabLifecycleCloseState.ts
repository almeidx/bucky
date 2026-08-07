import type { BrowseTabState } from "../../../../shared/types.js";
import {
  areBrowseTabsSameLocation,
  isActiveConnectionSelectionSource,
  shellStatusForTab,
  userActionErrorMessage,
} from "../../utils/appHelpers.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import { STALE_TAB_LIFECYCLE_STATUS } from "./tabLifecycleActionTypes.js";

interface StaleCloseResponseOptions {
  activeAfterClose?: BrowseTabState;
  activeBeforeClose?: BrowseTabState;
  closingActiveTab: boolean;
  responseActiveTab?: BrowseTabState;
  source?: ConnectionSelectionSource;
}

export function closeTabFailureStatus(error: unknown): string {
  return `Close tab failed: ${userActionErrorMessage(error)}`;
}

export function isStaleCloseResponse({
  activeAfterClose,
  activeBeforeClose,
  closingActiveTab,
  responseActiveTab,
  source,
}: StaleCloseResponseOptions): boolean {
  if (closingActiveTab) {
    if (areBrowseTabsSameLocation(activeAfterClose, responseActiveTab)) {
      return false;
    }
    return Boolean(source && !isActiveConnectionSelectionSource(activeAfterClose, source));
  }
  return activeAfterClose?.id !== activeBeforeClose?.id;
}

export function staleTabLifecycleObjectPageState(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_TAB_LIFECYCLE_STATUS,
  };
}

export function closedActiveTabObjectPageState(next: BrowseTabState | undefined): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: shellStatusForTab(next),
    fullyLoaded: false,
  };
}
