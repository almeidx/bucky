import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import type {
  AppStoreSnapshotAccess,
  AppStoreSnapshotActionOptions,
} from "./appStoreLifecycleSnapshotTypes.js";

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
