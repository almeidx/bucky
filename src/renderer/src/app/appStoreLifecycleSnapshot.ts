import { createAppStoreConfigSnapshotActions } from "./appStoreLifecycleConfigSnapshots.js";
import { createAppStoreSnapshotAccess } from "./appStoreLifecycleSnapshotAccess.js";
import type { AppStoreSnapshotActionOptions } from "./appStoreLifecycleSnapshotTypes.js";
import { createAppStoreStateSnapshotActions } from "./appStoreLifecycleStateSnapshots.js";
import type { AppStoreSnapshotActions } from "./appStoreLifecycleTypes.js";

export type { AppStoreSnapshotActionOptions } from "./appStoreLifecycleSnapshotTypes.js";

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
