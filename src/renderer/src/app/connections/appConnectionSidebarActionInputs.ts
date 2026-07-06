import type { useSidebarActions } from "../../components/chrome/useSidebarActions.js";
import type { AppConnectionActionsOptions } from "./appConnectionActionTypes.js";
import type { ConnectionCommandActions } from "./useConnectionCommandActions.js";
import type { ConnectionEditorActions } from "./useConnectionEditorActions.js";
import type { ManualBucketActions } from "../buckets/useManualBucketActions.js";

type SidebarActionsOptions = Parameters<typeof useSidebarActions>[0];

export function buildConnectionSidebarOptions(
  { sidebarNavigationActions }: AppConnectionActionsOptions,
  commandActions: ConnectionCommandActions,
  editorActions: ConnectionEditorActions,
  manualBucketActions: ManualBucketActions,
): SidebarActionsOptions {
  return {
    connectionCommandActions: commandActions,
    connectionEditorActions: editorActions,
    manualBucketActions,
    sidebarNavigationActions,
  };
}
