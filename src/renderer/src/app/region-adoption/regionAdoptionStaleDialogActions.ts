import type { BrowseTabState } from "../../../../shared/types.js";
import { isSameRegionMismatchDialog } from "../../utils/appHelpers.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { RegionMismatchDialog } from "./regionAdoptionActionTypes.js";
import {
  isStaleRegionAdoptionDialog,
  staleRegionAdoptionObjectPage,
} from "./regionAdoptionState.js";

export interface RegionAdoptionStaleDialogOptions {
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function closeStaleRegionMismatchDialog(
  regionDialog: RegionMismatchDialog,
  { latestActiveTab, setDialog, setObjectPage }: RegionAdoptionStaleDialogOptions,
): boolean {
  if (!isStaleRegionAdoptionDialog(regionDialog, latestActiveTab())) {
    return false;
  }
  setDialog((current) =>
    isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current,
  );
  setObjectPage(staleRegionAdoptionObjectPage);
  return true;
}
