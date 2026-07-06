import type { RendererSnapshot } from "../../../../shared/types.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import type { AppStoreSnapshotActionDependencies } from "./appStoreLifecycleSnapshotTypes.js";

export function snapshotWithConfig(patch: Partial<RendererSnapshot["config"]>): RendererSnapshot {
  const snapshot = makeSnapshot(makeState());
  return {
    ...snapshot,
    config: {
      ...snapshot.config,
      ...patch,
    },
  };
}

export function createSnapshotRecorder(
  latest?: RendererSnapshot,
): AppStoreSnapshotActionDependencies & {
  appliedSnapshots: RendererSnapshot[];
  setLatest(next?: RendererSnapshot): void;
} {
  const appliedSnapshots: RendererSnapshot[] = [];
  return {
    appliedSnapshots,
    applySnapshot(next) {
      latest = next;
      appliedSnapshots.push(next);
    },
    latestSnapshot() {
      return latest;
    },
    setLatest(next) {
      latest = next;
    },
  };
}
