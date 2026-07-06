import { closeContextMenu, closeContextMenus } from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import type { AppObjectActionsOptions } from "../objects/appObjectActionTypes.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { AppTransferActions } from "../transfers/useAppTransferActions.js";

type ObjectActionsOptions = AppObjectActionsOptions;

export function buildDomainObjectActionsOptions(
  {
    api,
    browserActions: { objectDetailsActions },
    browserRequests,
    store,
  }: AppControllerDomainActionsOptions,
  {
    copyBucketName,
    copyInspectorRawKey,
    copyInspectorS3Uri,
    copySelection,
  }: ObjectActionsOptions["clipboardActions"],
  { requestDownload }: Pick<AppTransferActions, "requestDownload">,
): ObjectActionsOptions {
  return {
    api,
    clipboardActions: {
      copyBucketName,
      copyInspectorRawKey,
      copyInspectorS3Uri,
      copySelection,
    },
    contextMenuActions: { closeContextMenu, closeContextMenus },
    focusActions: browserRequests.focus,
    objectDetailsActions,
    requestDownload,
    setters: {
      setDialog,
      setInspector: store.setInspector,
      setObjectPage: store.setObjectPage,
    },
    snapshotActions: {
      applySnapshot: store.applySnapshot,
      latestActiveTab: store.latestActiveTab,
      latestSnapshot: store.latestSnapshot,
    },
  };
}
