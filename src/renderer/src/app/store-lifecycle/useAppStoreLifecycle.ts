import { useEffect, useRef } from "react";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { createMountedAppStoreSetters } from "./appStoreLifecycleSetters.js";
import { createAppStoreSnapshotActions } from "./appStoreLifecycleSnapshot.js";
import type { AppStoreLifecycle, AppStoreLifecycleOptions } from "./appStoreLifecycleTypes.js";
import { resetAppStoresOnUnmount } from "../state/resetAppStoresOnUnmount.js";

export type {
  AppStoreLifecycle,
  AppStoreLifecycleOptions,
  AppStoreSetters,
  AppStoreSnapshotActions,
} from "./appStoreLifecycleTypes.js";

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
