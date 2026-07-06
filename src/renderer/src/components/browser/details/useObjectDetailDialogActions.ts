import {
  createObjectDetailDialogActions,
  type ObjectDetailDialogActionRunnerOptions,
  type ObjectDetailDialogActions,
} from "./objectDetailDialogActionRunner.js";

type ObjectDetailDialogActionsOptions = ObjectDetailDialogActionRunnerOptions;

export type { ObjectDetailDialogActions } from "./objectDetailDialogActionRunner.js";

export function useObjectDetailDialogActions({
  activeTab,
  latestActiveTab,
  loadObjectDetailsForLocation,
  setDialog,
  setObjectPage,
  setPreview,
}: ObjectDetailDialogActionsOptions): ObjectDetailDialogActions {
  return createObjectDetailDialogActions({
    activeTab,
    latestActiveTab,
    loadObjectDetailsForLocation,
    setDialog,
    setObjectPage,
    setPreview,
  });
}
