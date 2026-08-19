import { type ComponentProps, useRef, useState } from "react";
import { type BuckyApi } from "../../../../preload/api.js";
import { type RendererSnapshot } from "../../../../shared/types.js";
import { type AppShell } from "../../components/app/AppShell.js";
import { buildAppShellProps } from "../../components/app/appRenderProps.js";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { useThemeModeSync } from "../../state/themeModeStore.js";
import {
  type BrowserRequestController,
  useBrowserRequestController,
} from "../browser/useBrowserRequestController.js";
import {
  type AppStoreLifecycle,
  useAppStoreLifecycle,
} from "../store-lifecycle/useAppStoreLifecycle.js";
import { type AppControllerActionRefs } from "./appControllerActionTypes.js";
import { useAppControllerActions } from "./useAppControllerActions.js";

type AppShellProps = ComponentProps<typeof AppShell>;

type AppController =
  | {
      kind: "boot";
      isRetrying: boolean;
      onRetry(): void;
    }
  | {
      kind: "ready";
      shellProps: AppShellProps;
    };

export function useAppController(): AppController {
  const api = getBuckyApi();
  useThemeModeSync();
  const controllerState = useAppControllerState();
  const { loadInitialSnapshot, shellActions } = useAppControllerActions({
    api,
    browserRequests: controllerState.browserRequests,
    refs: controllerState.refs,
    store: controllerState.store,
  });
  const retryInFlightRef = useRef(false);
  const [isRetrying, setIsRetrying] = useState(false);

  function retryStartup(): void {
    if (retryInFlightRef.current) {
      return;
    }
    retryInFlightRef.current = true;
    setIsRetrying(true);
    void loadInitialSnapshot().finally(() => {
      retryInFlightRef.current = false;
      setIsRetrying(false);
    });
  }

  if (!controllerState.ready) {
    return { kind: "boot", isRetrying, onRetry: retryStartup };
  }

  return {
    kind: "ready",
    shellProps: buildAppShellProps({
      refs: controllerState.refs,
      actions: shellActions,
    }),
  };
}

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

export function buildAppControllerStateModel(
  options: AppControllerStateModelOptions,
): AppControllerStateModel {
  return {
    ready: options.snapshot !== undefined,
  };
}

export function useAppControllerRefs(): AppControllerActionRefs {
  const tableRef = useRef<HTMLDivElement>(null);
  const pathInputRef = useRef<HTMLInputElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);

  return { filterInputRef, pathInputRef, tableRef };
}

export function getBuckyApi(): BuckyApi {
  const api = window.bucky;
  if (!api) {
    throw new Error("Missing Bucky preload API.");
  }
  return api;
}

export interface AppControllerStateModel {
  ready: boolean;
}

export interface AppControllerStateModelOptions {
  snapshot?: RendererSnapshot;
}
