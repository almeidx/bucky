import { useSidebarActions } from "../../components/chrome/useSidebarActions.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import { buildConnectionCommandOptions } from "./appConnectionCommandActionInputs.js";
import { buildConnectionEditorOptions } from "./appConnectionEditorActionInputs.js";
import { buildConnectionImportOptions } from "./appConnectionImportActionInputs.js";
import { buildConnectionManualBucketOptions } from "./appConnectionManualBucketActionInputs.js";
import { buildConnectionRemovalOptions } from "./appConnectionRemovalActionInputs.js";
import { buildConnectionSidebarOptions } from "./appConnectionSidebarActionInputs.js";
import type {
  AppConnectionActionBuilderOptions,
  AppConnectionActions,
  AppConnectionActionsOptions,
} from "./appConnectionActionTypes.js";
import { useConnectionCommandActions } from "./useConnectionCommandActions.js";
import { useConnectionEditorActions } from "./useConnectionEditorActions.js";
import { useConnectionImportActions } from "./useConnectionImportActions.js";
import { useConnectionRemovalActions } from "./useConnectionRemovalActions.js";
import { useManualBucketActions } from "../buckets/useManualBucketActions.js";

export type {
  AppConnectionActionBuilderOptions,
  AppConnectionActions,
  AppConnectionActionsOptions,
} from "./appConnectionActionTypes.js";

export function useAppConnectionActions({
  api,
  bucketActions,
  cleanupActions,
  setters,
  sidebarNavigationActions,
  snapshotActions,
  viewActions,
}: AppConnectionActionsOptions): AppConnectionActions {
  const activeTab = useRendererActiveTab();
  const dialog = useDialogState();
  const options: AppConnectionActionBuilderOptions = {
    activeTab,
    api,
    bucketActions,
    cleanupActions,
    dialog,
    setters,
    sidebarNavigationActions,
    snapshotActions,
    viewActions,
  };
  const commandActions = useConnectionCommandActions(buildConnectionCommandOptions(options));
  const manualBucketActions = useManualBucketActions(buildConnectionManualBucketOptions(options));
  const importActions = useConnectionImportActions(buildConnectionImportOptions(options));
  const editorActions = useConnectionEditorActions(buildConnectionEditorOptions(options));
  const removalActions = useConnectionRemovalActions(buildConnectionRemovalOptions(options));
  const sidebarActions = useSidebarActions(
    buildConnectionSidebarOptions(options, commandActions, editorActions, manualBucketActions),
  );

  return {
    commandActions,
    editorActions,
    importActions,
    manualBucketActions,
    removalActions,
    sidebarActions,
  };
}
