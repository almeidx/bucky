import { useEffect, useRef } from "react";
import { type AppState, type RendererSnapshot } from "../../../../shared/types.js";
import {
  resetAppUi,
  setDraggingUpload as setDraggingUploadState,
  setOpeningBucket as setOpeningBucketState,
  setStartupError as setStartupErrorState,
  setSwitchingConnectionId as setSwitchingConnectionIdState,
  setTestingConnectionId as setTestingConnectionIdState,
} from "../../state/appUiStore.js";
import {
  resetBucketList,
  setBucketListNotice as setBucketListNoticeState,
  setBuckets as setBucketsState,
} from "../../state/bucketListStore.js";
import { resetCommandPalette } from "../../state/commandPaletteStore.js";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { resetDialog } from "../../state/dialogStore.js";
import {
  resetObjectDetails,
  setInspector as setInspectorState,
  setPreview as setPreviewState,
} from "../../state/objectDetailsStore.js";
import { resetObjectListFocus } from "../../state/objectListFocusStore.js";
import {
  resetObjectPage,
  setObjectPage as setObjectPageState,
} from "../../state/objectPageStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { resetRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { resetTransferActivity } from "../../state/transferActivityStore.js";
import { createAppStoreConfigSnapshotActions } from "./appStoreLifecycleConfigSnapshots.js";
import {
  type AppStoreSnapshotAccess,
  type AppStoreSnapshotActionDependencies,
  type AppStoreSnapshotActionOptions,
  type AppStoreStateSnapshotActions,
} from "./appStoreLifecycleSnapshotTypes.js";
import {
  type AppStoreLifecycle,
  type AppStoreLifecycleOptions,
  type AppStoreSetters,
  type AppStoreSnapshotActions,
  type MutableValueRef,
} from "./appStoreLifecycleTypes.js";
export type {
  AppStoreLifecycle,
  AppStoreLifecycleOptions,
  AppStoreSetters,
  AppStoreSnapshotActions,
} from "./appStoreLifecycleTypes.js";
export type { AppStoreSnapshotActionOptions } from "./appStoreLifecycleSnapshotTypes.js";

export function useAppStoreLifecycle({ snapshot }: AppStoreLifecycleOptions): AppStoreLifecycle {
  const snapshotRef = useRef<RendererSnapshot | undefined>(undefined);
  const appUiMountedRef = useRef(true);
  const bucketListMountedRef = useRef(true);
  const objectDetailsMountedRef = useRef(true);
  const objectPageMountedRef = useRef(true);
  const rendererSnapshotMountedRef = useRef(true);

  useEffect(() => {
    appUiMountedRef.current = true;
    bucketListMountedRef.current = true;
    objectDetailsMountedRef.current = true;
    objectPageMountedRef.current = true;
    rendererSnapshotMountedRef.current = true;
    return () => {
      appUiMountedRef.current = false;
      bucketListMountedRef.current = false;
      objectDetailsMountedRef.current = false;
      objectPageMountedRef.current = false;
      rendererSnapshotMountedRef.current = false;
      snapshotRef.current = undefined;
      resetAppStoresOnUnmount();
    };
  }, []);

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const snapshotActions = createAppStoreSnapshotActions({
    rendererSnapshotMountedRef,
    snapshot,
    snapshotRef,
  });
  const setters = createMountedAppStoreSetters({
    appUiMountedRef,
    bucketListMountedRef,
    objectDetailsMountedRef,
    objectPageMountedRef,
  });

  return {
    ...snapshotActions,
    ...setters,
  };
}

export function resetAppStoresOnUnmount(): void {
  resetDialog();
  resetCommandPalette();
  closeContextMenus();
  resetAppUi();
  resetBucketList();
  resetRequestLifecycle();
  resetObjectDetails();
  resetObjectListFocus();
  resetObjectPage();
  resetRendererSnapshot();
  resetTransferActivity();
}

export function createMountedAppStoreSetters({
  appUiMountedRef,
  bucketListMountedRef,
  objectDetailsMountedRef,
  objectPageMountedRef,
}: MountedAppStoreSetterOptions): AppStoreSetters {
  return {
    setBucketListNotice: createMountedStoreSetter(bucketListMountedRef, setBucketListNoticeState),
    setBuckets: createMountedStoreSetter(bucketListMountedRef, setBucketsState),
    setDraggingUpload: createMountedStoreSetter(appUiMountedRef, setDraggingUploadState),
    setInspector: createMountedStoreSetter(objectDetailsMountedRef, setInspectorState),
    setObjectPage: createMountedStoreSetter(objectPageMountedRef, setObjectPageState),
    setOpeningBucket: createMountedStoreSetter(appUiMountedRef, setOpeningBucketState),
    setPreview: createMountedStoreSetter(objectDetailsMountedRef, setPreviewState),
    setStartupError: createMountedStoreSetter(appUiMountedRef, setStartupErrorState),
    setSwitchingConnectionId: createMountedStoreSetter(
      appUiMountedRef,
      setSwitchingConnectionIdState,
    ),
    setTestingConnectionId: createMountedStoreSetter(appUiMountedRef, setTestingConnectionIdState),
  };
}

export function createMountedStoreSetter<TArgs extends unknown[]>(
  mountedRef: MutableValueRef<boolean>,
  setter: (...args: TArgs) => void,
): (...args: TArgs) => void {
  return (...args) => {
    if (!mountedRef.current) {
      return;
    }
    setter(...args);
  };
}

export interface MountedAppStoreSetterOptions {
  appUiMountedRef: MutableValueRef<boolean>;
  bucketListMountedRef: MutableValueRef<boolean>;
  objectDetailsMountedRef: MutableValueRef<boolean>;
  objectPageMountedRef: MutableValueRef<boolean>;
}

export function createAppStoreSnapshotActions({
  rendererSnapshotMountedRef,
  snapshot,
  snapshotRef,
}: AppStoreSnapshotActionOptions): AppStoreSnapshotActions {
  const snapshotAccess = createAppStoreSnapshotAccess({
    rendererSnapshotMountedRef,
    snapshot,
    snapshotRef,
  });
  const dependencies = {
    applySnapshot: snapshotAccess.applySnapshot,
    latestSnapshot: snapshotAccess.latestSnapshot,
  };

  return {
    ...createAppStoreConfigSnapshotActions(dependencies),
    ...createAppStoreStateSnapshotActions(dependencies),
    ...snapshotAccess,
  };
}

export function createAppStoreSnapshotAccess({
  rendererSnapshotMountedRef,
  snapshot,
  snapshotRef,
}: AppStoreSnapshotActionOptions): AppStoreSnapshotAccess {
  function applySnapshot(next: NonNullable<AppStoreSnapshotActionOptions["snapshot"]>): void {
    if (!rendererSnapshotMountedRef.current) {
      return;
    }
    snapshotRef.current = next;
    setRendererSnapshot(next);
  }

  function latestSnapshot(): AppStoreSnapshotActionOptions["snapshot"] {
    return snapshotRef.current ?? snapshot;
  }

  function latestActiveTab() {
    const latest = latestSnapshot();
    return latest?.state.tabs.find((tab) => tab.id === latest.state.activeTabId);
  }

  function isRendererSnapshotMounted(): boolean {
    return rendererSnapshotMountedRef.current;
  }

  return {
    applySnapshot,
    isRendererSnapshotMounted,
    latestActiveTab,
    latestSnapshot,
  };
}

export function createAppStoreStateSnapshotActions({
  applySnapshot,
  latestSnapshot,
}: AppStoreSnapshotActionDependencies): AppStoreStateSnapshotActions {
  function applyLayoutState(state: AppState): void {
    const latest = latestSnapshot();
    if (!latest) {
      return;
    }
    applySnapshot({
      ...latest,
      state: {
        ...latest.state,
        layout: state.layout,
      },
    });
  }

  function applyTabState(state: AppState): void {
    const latest = latestSnapshot();
    if (!latest) {
      return;
    }
    applySnapshot({ ...latest, state });
  }

  return {
    applyLayoutState,
    applyTabState,
  };
}
