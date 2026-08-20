import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isActiveDialogSourceInState } from "../../state/dialogSourceStateGuards.js";
export {
  type RegionAdoptionPromptOptions,
  regionAdoptionPromptState,
} from "./regionAdoptionPromptState.js";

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

export const STALE_REGION_ADOPTION_STATUS =
  "Bucket region selection changed. Repeat the region adoption to continue.";

export function regionAdoptionSaveFailureObjectPage(
  current: ObjectPageState,
  message: string,
): ObjectPageState {
  return {
    ...current,
    status: `Bucket region save failed: ${message}`,
  };
}

export function staleRegionAdoptionObjectPage(current: ObjectPageState): ObjectPageState {
  return { ...current, status: STALE_REGION_ADOPTION_STATUS };
}
