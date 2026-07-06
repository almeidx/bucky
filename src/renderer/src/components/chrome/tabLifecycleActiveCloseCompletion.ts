import type { BrowseTabState } from "../../../../shared/types.js";
import { connectionDialogSourceFromTab } from "../../utils/appHelpers.js";
import type { TabLifecycleActionsOptions } from "./tabLifecycleActionTypes.js";
import { closedActiveTabObjectPageState } from "./tabLifecycleCloseState.js";

export type TabLifecycleActiveCloseCompletionOptions = Pick<
  TabLifecycleActionsOptions,
  | "cleanupActions"
  | "focusActions"
  | "loadBuckets"
  | "refreshPrefix"
  | "setBuckets"
  | "setObjectPage"
  | "setPreview"
>;

export async function completeActiveTabClose(
  next: BrowseTabState | undefined,
  {
    cleanupActions,
    focusActions,
    loadBuckets,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setPreview,
  }: TabLifecycleActiveCloseCompletionOptions,
): Promise<void> {
  cleanupActions.clearInspectorDetails();
  setPreview(undefined);
  focusActions.setSelectedIndexAnchor(undefined);
  focusActions.setFocusedRowId(undefined);
  if (next?.connectionId) {
    void loadBuckets(next.connectionId, { source: connectionDialogSourceFromTab(next) });
  } else {
    setBuckets([]);
  }
  if (next?.connectionId && next.bucket) {
    await refreshPrefix(next);
    return;
  }
  setObjectPage(closedActiveTabObjectPageState(next));
}
