import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";

export type LoadAllActionApi = LoadAllRunnerDependencies["api"] & {
  cancelListPrefixRequest(requestId: string): Promise<void>;
};

export interface LoadAllActionRunnerOptions extends Omit<LoadAllRunnerDependencies, "api"> {
  activeTab?: BrowseTabState;
  api: LoadAllActionApi;
  dialog: DialogState;
  setDialog(update: DialogStateUpdater): void;
  updateViewState(patch: Partial<BrowseTabState>, failureLabel: string): Promise<boolean>;
}
