import type { BrowseTabState, ConnectionMetadata } from "../../../../shared/types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  createRegionAdoptionConfirmationActions,
  type RegionAdoptionActionRunnerOptions,
  type RegionAdoptionConfirmationActions,
} from "./regionAdoptionActionRunner.js";
import {
  regionAdoptionPromptState,
  type RegionAdoptionPromptOptions,
} from "./regionAdoptionState.js";

interface RegionAdoptionPromptActionsOptions {
  latestConnections(): readonly ConnectionMetadata[];
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface RegionAdoptionPromptActions {
  promptForRegionAdoption(
    error: unknown,
    retryTab: BrowseTabState,
    options?: RegionAdoptionPromptOptions,
  ): boolean;
}

export type { RegionAdoptionConfirmationActions };

export function useRegionAdoptionPromptActions({
  latestConnections,
  setDialog,
  setObjectPage,
}: RegionAdoptionPromptActionsOptions): RegionAdoptionPromptActions {
  function promptForRegionAdoption(
    error: unknown,
    retryTab: BrowseTabState,
    options: RegionAdoptionPromptOptions = {},
  ): boolean {
    const prompt = regionAdoptionPromptState({
      connections: latestConnections(),
      error,
      options,
      retryTab,
    });
    if (!prompt) {
      return false;
    }
    setObjectPage((current) => ({
      ...current,
      loading: false,
      status: prompt.objectPageStatus,
    }));
    setDialog(prompt.dialog);
    return true;
  }

  return { promptForRegionAdoption };
}

export function useRegionAdoptionConfirmationActions(
  options: RegionAdoptionActionRunnerOptions,
): RegionAdoptionConfirmationActions {
  return createRegionAdoptionConfirmationActions(options);
}
