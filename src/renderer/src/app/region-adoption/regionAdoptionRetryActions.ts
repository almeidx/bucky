import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type {
  RegionAdoptionRetryOptions,
  RegionMismatchDialog,
} from "./regionAdoptionActionTypes.js";
import { regionAdoptionRetryTarget } from "./regionAdoptionState.js";

export interface RegionAdoptionRetryActionOptions {
  jumpPathFromTab(
    tab: BrowseTabState,
    path: string,
    options?: RegionAdoptionRetryOptions,
  ): Promise<void>;
  latestActiveTab(): BrowseTabState | undefined;
  refreshPrefix(tab: BrowseTabState, options?: RegionAdoptionRetryOptions): Promise<void>;
}

export async function retryAfterRegionAdoption({
  regionDialog,
  state,
  jumpPathFromTab,
  latestActiveTab,
  refreshPrefix,
}: RegionAdoptionRetryActionOptions & {
  regionDialog: RegionMismatchDialog;
  state: RendererSnapshot["state"];
}): Promise<void> {
  const retryTarget = regionAdoptionRetryTarget(regionDialog, latestActiveTab(), state);
  if (!retryTarget) {
    return;
  }
  const retryOptions = { regionAdoptionAttempted: true };
  if (retryTarget.retryPath !== undefined) {
    await jumpPathFromTab(retryTarget.retryTab, retryTarget.retryPath, retryOptions);
    return;
  }
  await refreshPrefix(retryTarget.retryTab, retryOptions);
}
