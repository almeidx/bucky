import type { BrowseTabState } from "../../../../shared/types.js";
import {
  connectionDialogSourceFromTab,
  dialogSourceFromTab,
} from "../../state/dialogSourceFactories.js";
import {
  STALE_TAB_ACTIVATION_STATUS,
  type TabLifecycleActionsOptions,
} from "./tabLifecycleActionTypes.js";
import {
  activatedTabShellObjectPageState,
  activatingTabObjectPageState,
} from "./tabLifecycleActivationState.js";

export type TabLifecycleActivationCompletionOptions = Pick<
  TabLifecycleActionsOptions,
  | "cleanupActions"
  | "closeContextMenus"
  | "focusActions"
  | "loadBuckets"
  | "refreshPrefix"
  | "setBuckets"
  | "setObjectPage"
  | "setPreview"
>;

export async function completeTabActivation(
  tab: BrowseTabState,
  {
    cleanupActions,
    closeContextMenus,
    focusActions,
    loadBuckets,
    refreshPrefix,
    setBuckets,
    setObjectPage,
    setPreview,
  }: TabLifecycleActivationCompletionOptions,
): Promise<void> {
  cleanupActions.clearInspectorDetails();
  setPreview(undefined);
  focusActions.setSelectedIndexAnchor(undefined);
  focusActions.setFocusedRowId(undefined);
  focusActions.setNavigationRowId(undefined);
  closeContextMenus();
  if (tab.connectionId) {
    void loadBuckets(tab.connectionId, {
      source: connectionDialogSourceFromTab(tab),
    });
  } else {
    setBuckets([]);
  }
  if (tab.connectionId && tab.bucket) {
    setObjectPage(activatingTabObjectPageState());
    await refreshPrefix(tab, {
      restoreSelection: !tab.loaded,
      source: dialogSourceFromTab(tab),
      staleStatus: STALE_TAB_ACTIVATION_STATUS,
    });
    return;
  }
  setObjectPage(activatedTabShellObjectPageState(tab));
}
