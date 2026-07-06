import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import {
  dialogSourceFromTab,
  isActiveDialogSource,
  isActiveDialogSourceInState,
} from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";

export interface RegionAdoptionRetryTarget {
  retryPath?: string;
  retryTab: BrowseTabState;
  source: DialogSource;
}

export function isStaleRegionAdoptionDialog(
  regionDialog: Extract<DialogState, { kind: "region-mismatch" }>,
  activeTab?: BrowseTabState,
): boolean {
  const retrySource = dialogSourceFromTab(regionDialog.retryTab);
  return Boolean(retrySource && !isActiveDialogSource(activeTab, retrySource));
}

export function regionAdoptionRetryTarget(
  regionDialog: Extract<DialogState, { kind: "region-mismatch" }>,
  activeTab: BrowseTabState | undefined,
  state: AppState,
): RegionAdoptionRetryTarget | undefined {
  const retryTab = regionDialog.retryTab;
  const source = dialogSourceFromTab(retryTab);
  if (
    !retryTab ||
    !source ||
    !isActiveDialogSource(activeTab, source) ||
    !isActiveDialogSourceInState(state, source)
  ) {
    return undefined;
  }
  return { retryPath: regionDialog.retryPath, retryTab, source };
}
