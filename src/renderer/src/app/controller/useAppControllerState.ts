import { closeContextMenus } from "../../state/contextMenuStore.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import type { AppControllerActionRefs } from "./appControllerActionTypes.js";
import { buildAppControllerStateModel } from "./appControllerStateModel.js";
import {
  useAppStoreLifecycle,
  type AppStoreLifecycle,
} from "../store-lifecycle/useAppStoreLifecycle.js";
import { useAppControllerRefs } from "./useAppControllerRefs.js";
import {
  useBrowserRequestController,
  type BrowserRequestController,
} from "../browser/useBrowserRequestController.js";

interface AppControllerState {
  browserRequests: BrowserRequestController;
  ready: boolean;
  refs: AppControllerActionRefs;
  store: AppStoreLifecycle;
}

export function useAppControllerState(): AppControllerState {
  const dialog = useDialogState();
  const snapshot = useRendererSnapshot();
  const refs = useAppControllerRefs();
  const store = useAppStoreLifecycle({ snapshot });
  const browserRequests = useBrowserRequestController({
    closeContextMenus,
    dialogOpen: dialog.kind !== "none",
    setInspector: store.setInspector,
    setPreview: store.setPreview,
  });
  const model = buildAppControllerStateModel({
    snapshot,
  });

  return {
    browserRequests,
    ready: model.ready,
    refs,
    store,
  };
}
