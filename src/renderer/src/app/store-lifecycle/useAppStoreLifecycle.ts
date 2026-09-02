import { useEffect, useState } from "react";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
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
  setPreviewTarget as setPreviewTargetState,
} from "../../state/objectDetailsStore.js";
import { resetObjectListFocus } from "../../state/objectListFocusStore.js";
import {
  resetObjectPage,
  setObjectPage as setObjectPageState,
} from "../../state/objectPageStore.js";
import {
  getRendererActiveTab,
  getRendererSnapshot,
  resetRendererSnapshot,
  setRendererSnapshot,
} from "../../state/rendererSnapshotStore.js";
import { resetRequestLifecycle } from "../../state/requestLifecycleStore.js";
import { resetTransferActivity } from "../../state/transferActivityStore.js";
import { createAppStoreConfigSnapshotActions } from "./appStoreLifecycleConfigSnapshots.js";
import type {
  AppStoreSnapshotAccess,
  AppStoreSnapshotActionDependencies,
  AppStoreSnapshotActionOptions,
  AppStoreStateSnapshotActions,
} from "./appStoreLifecycleSnapshotTypes.js";
import type {
  AppStoreLifecycle,
  AppStoreSetters,
  AppStoreSnapshotActions,
  MutableValueRef,
} from "./appStoreLifecycleTypes.js";
export type {
  AppStoreLifecycle,
  AppStoreSetters,
  AppStoreSnapshotActions,
} from "./appStoreLifecycleTypes.js";
export type { AppStoreSnapshotActionOptions } from "./appStoreLifecycleSnapshotTypes.js";

export function useAppStoreLifecycle(): AppStoreLifecycle {
  const [{ lifecycle, mounted }] = useState(createAppStoreLifecycle);

  useEffect(() => {
    setAppStoresMounted(mounted, true);
    return () => {
      setAppStoresMounted(mounted, false);
      resetAppStoresOnUnmount();
    };
  }, [mounted]);

  return lifecycle;
}

interface AppStoreMountedFlags {
  appUi: MutableValueRef<boolean>;
  bucketList: MutableValueRef<boolean>;
  objectDetails: MutableValueRef<boolean>;
  objectPage: MutableValueRef<boolean>;
  rendererSnapshot: MutableValueRef<boolean>;
}

function createAppStoreLifecycle(): {
  lifecycle: AppStoreLifecycle;
  mounted: AppStoreMountedFlags;
} {
  const mounted: AppStoreMountedFlags = {
    appUi: { current: true },
    bucketList: { current: true },
    objectDetails: { current: true },
    objectPage: { current: true },
    rendererSnapshot: { current: true },
  };
  return {
    lifecycle: {
      ...createAppStoreSnapshotActions({ rendererSnapshotMountedRef: mounted.rendererSnapshot }),
      ...createMountedAppStoreSetters({
        appUiMountedRef: mounted.appUi,
        bucketListMountedRef: mounted.bucketList,
        objectDetailsMountedRef: mounted.objectDetails,
        objectPageMountedRef: mounted.objectPage,
      }),
    },
    mounted,
  };
}

function setAppStoresMounted(mounted: AppStoreMountedFlags, value: boolean): void {
  for (const flag of Object.values(mounted)) {
    flag.current = value;
  }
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
    setPreviewTarget: createMountedStoreSetter(objectDetailsMountedRef, setPreviewTargetState),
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
}: AppStoreSnapshotActionOptions): AppStoreSnapshotActions {
  const snapshotAccess = createAppStoreSnapshotAccess({ rendererSnapshotMountedRef });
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
}: AppStoreSnapshotActionOptions): AppStoreSnapshotAccess {
  function applySnapshot(next: RendererSnapshot): void {
    if (!rendererSnapshotMountedRef.current) {
      return;
    }
    setRendererSnapshot(next);
  }

  function isRendererSnapshotMounted(): boolean {
    return rendererSnapshotMountedRef.current;
  }

  return {
    applySnapshot,
    isRendererSnapshotMounted,
    latestActiveTab: getRendererActiveTab,
    latestSnapshot: getRendererSnapshot,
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
