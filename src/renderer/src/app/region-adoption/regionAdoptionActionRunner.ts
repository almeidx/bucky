import type { RendererSnapshot } from "../../../../shared/types.js";
import { isSameRegionMismatchDialog, userActionErrorMessage } from "../../utils/appHelpers.js";
import type {
  RegionAdoptionActionRunnerOptions,
  RegionAdoptionConfirmationActions,
} from "./regionAdoptionActionTypes.js";
import { retryAfterRegionAdoption } from "./regionAdoptionRetryActions.js";
import { regionAdoptionSaveFailureObjectPage } from "./regionAdoptionState.js";
import { closeStaleRegionMismatchDialog } from "./regionAdoptionStaleDialogActions.js";

export type {
  RegionAdoptionActionRunnerOptions,
  RegionAdoptionApi,
  RegionAdoptionConfirmationActions,
  RegionAdoptionRetryOptions,
} from "./regionAdoptionActionTypes.js";

export function createRegionAdoptionConfirmationActions({
  api,
  dialog,
  applyConfigSnapshot,
  jumpPathFromTab,
  latestActiveTab,
  refreshPrefix,
  setDialog,
  setObjectPage,
}: RegionAdoptionActionRunnerOptions): RegionAdoptionConfirmationActions {
  const staleDialogOptions = {
    latestActiveTab,
    setDialog,
    setObjectPage,
  };

  async function confirmRegionAdoption(): Promise<void> {
    if (dialog.kind !== "region-mismatch") {
      return;
    }
    const regionDialog = dialog;
    let next: RendererSnapshot;
    try {
      next = await api.rememberBucketRegion(
        regionDialog.connectionId,
        regionDialog.bucket,
        regionDialog.correctRegion,
      );
    } catch (error) {
      if (closeStaleRegionMismatchDialog(regionDialog, staleDialogOptions)) {
        return;
      }
      setObjectPage((current) =>
        regionAdoptionSaveFailureObjectPage(current, userActionErrorMessage(error)),
      );
      return;
    }
    applyConfigSnapshot(next);
    if (closeStaleRegionMismatchDialog(regionDialog, staleDialogOptions)) {
      return;
    }
    setDialog((current) =>
      isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current,
    );
    await retryAfterRegionAdoption({
      jumpPathFromTab,
      latestActiveTab,
      refreshPrefix,
      regionDialog,
      state: next.state,
    });
  }

  return { confirmRegionAdoption };
}
