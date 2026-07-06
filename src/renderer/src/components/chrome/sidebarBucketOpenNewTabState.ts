import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import {
  isActiveConnectionDialogSource,
  isTabActivationTargetInState,
} from "../../utils/appHelpers.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import { newBucketRootTab } from "./sidebarNavigationTabBuilders.js";

export function bucketNewTabForSource(
  source: ConnectionDialogSource,
  bucket: string,
): BrowseTabState {
  return newBucketRootTab(source.connectionId, bucket);
}

export function isCurrentBucketNewTabActivation({
  activeTab,
  source,
  state,
  target,
}: {
  activeTab: BrowseTabState | undefined;
  source: ConnectionDialogSource;
  state: AppState;
  target: BrowseTabState;
}): boolean {
  return (
    isActiveConnectionDialogSource(activeTab, source) && isTabActivationTargetInState(state, target)
  );
}
