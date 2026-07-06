import type { DialogState } from "../../state/dialogStore.js";
import type { AppBrowserActionsOptions } from "./appBrowserActionTypes.js";
import type { DirectJumpActions } from "../direct-jump/useDirectJumpActions.js";
import type { PrefixPageListActions } from "../prefixes/prefixPageListTypes.js";
import type { useRegionAdoptionConfirmationActions } from "../region-adoption/useRegionAdoptionActions.js";

type RegionAdoptionOptions = Parameters<typeof useRegionAdoptionConfirmationActions>[0];

export function buildCoreRegionAdoptionOptions(
  { api, setters, snapshotActions }: AppBrowserActionsOptions,
  { refreshPrefix }: Pick<PrefixPageListActions, "refreshPrefix">,
  { jumpPathFromTab }: Pick<DirectJumpActions, "jumpPathFromTab">,
  dialog: DialogState,
): RegionAdoptionOptions {
  return {
    api,
    dialog,
    applyConfigSnapshot: snapshotActions.applyConfigSnapshot,
    jumpPathFromTab,
    latestActiveTab: snapshotActions.latestActiveTab,
    refreshPrefix,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}
