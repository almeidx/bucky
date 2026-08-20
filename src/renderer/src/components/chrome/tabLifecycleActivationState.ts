import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { shellStatusForTab } from "../../state/browseTabNavigationHelpers.js";
import { isActiveConnectionSelectionSource } from "../../state/dialogSourceActiveGuards.js";
import { isTabActivationTargetInState } from "../../state/dialogSourceStateGuards.js";
import { areBrowseTabsSameLocation } from "../../state/dialogValueComparisons.js";
import type { ConnectionSelectionSource } from "../../state/dialogSources.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";

interface StaleActivationResponseOptions {
  activeTab?: BrowseTabState;
  source?: ConnectionSelectionSource;
  state: AppState;
  target: BrowseTabState;
}

export function activateTabFailureStatus(error: unknown): string {
  return `Activate tab failed: ${userActionErrorMessage(error)}`;
}

export function isStaleActivationResponse({
  activeTab,
  source,
  state,
  target,
}: StaleActivationResponseOptions): boolean {
  return (
    Boolean(
      source &&
      !isActiveConnectionSelectionSource(activeTab, source) &&
      !areBrowseTabsSameLocation(activeTab, target),
    ) || !isTabActivationTargetInState(state, target)
  );
}

export function staleTabActivationObjectPageState(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_TAB_ACTIVATION_STATUS,
  };
}

export function activatingTabObjectPageState(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Loading prefix.",
    fullyLoaded: false,
  };
}

export function activatedTabShellObjectPageState(tab: BrowseTabState): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: shellStatusForTab(tab),
    fullyLoaded: false,
  };
}
