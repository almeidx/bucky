import type { BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { regionAdoptionPromptState } from "../region-adoption/regionAdoptionState.js";

export const STALE_STARTUP_PREFIX_ACTIVATION_STATUS =
  "Tab activation changed. Select the tab again to load it.";

export const STARTUP_PREFIX_REFRESH_TO_LOAD_STATUS = "Refresh to load.";

export type StartupRegionMismatchDialogState = Extract<DialogState, { kind: "region-mismatch" }>;

export interface StartupRegionMismatchDialogInput {
  active: BrowseTabState;
  error: unknown;
  snapshot: RendererSnapshot;
}

export function staleStartupPrefixObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_STARTUP_PREFIX_ACTIVATION_STATUS,
  };
}

export function startupPrefixRefreshToLoadObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STARTUP_PREFIX_REFRESH_TO_LOAD_STATUS,
  };
}

export function startupRegionMismatchDialogState({
  active,
  error,
  snapshot,
}: StartupRegionMismatchDialogInput): StartupRegionMismatchDialogState | undefined {
  return regionAdoptionPromptState({
    connections: snapshot.config.connections,
    error,
    retryTab: active,
  })?.dialog;
}
