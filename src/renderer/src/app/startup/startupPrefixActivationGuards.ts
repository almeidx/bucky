import type { AppState, BrowseTabState } from "../../../../shared/types.js";
import {
  dialogSourceFromTab,
  isActiveDialogSource,
  isActiveDialogSourceInState,
} from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { staleStartupPrefixObjectPage } from "./startupPrefixState.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunnerTypes.js";

export type StartupPrefixSource = DialogSource | undefined;

export function startupPrefixSourceFromTab(active: BrowseTabState): StartupPrefixSource {
  return dialogSourceFromTab(active);
}

export function isStartupPrefixSourceActive(
  latestActiveTab: StartupPrefixRunnerDependencies["latestActiveTab"],
  source: StartupPrefixSource,
): boolean {
  return !source || isActiveDialogSource(latestActiveTab(), source);
}

export function isStartupPrefixSourceActiveInState(
  state: AppState,
  source: StartupPrefixSource,
): boolean {
  return !source || isActiveDialogSourceInState(state, source);
}

export function showStaleStartupPrefixStatus({
  setObjectPage,
}: Pick<StartupPrefixRunnerDependencies, "setObjectPage">): void {
  setObjectPage(staleStartupPrefixObjectPage);
}
