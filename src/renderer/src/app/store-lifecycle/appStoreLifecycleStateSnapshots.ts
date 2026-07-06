import type { AppState } from "../../../../shared/types.js";
import type {
  AppStoreSnapshotActionDependencies,
  AppStoreStateSnapshotActions,
} from "./appStoreLifecycleSnapshotTypes.js";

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
