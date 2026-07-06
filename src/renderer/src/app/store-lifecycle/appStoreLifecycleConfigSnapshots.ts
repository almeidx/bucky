import type { RendererSnapshot } from "../../../../shared/types.js";
import type {
  AppStoreConfigSnapshotActions,
  AppStoreSnapshotActionDependencies,
} from "./appStoreLifecycleSnapshotTypes.js";

type SnapshotConfig = RendererSnapshot["config"];
type MergeConfig = (current: SnapshotConfig, incoming: SnapshotConfig) => SnapshotConfig;

export function createAppStoreConfigSnapshotActions({
  applySnapshot,
  latestSnapshot,
}: AppStoreSnapshotActionDependencies): AppStoreConfigSnapshotActions {
  function applyConfigSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (_current, incoming) => incoming);
  }

  function applyRowSoftCeilingSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (current, incoming) => ({
      ...current,
      rowSoftCeiling: incoming.rowSoftCeiling,
    }));
  }

  function applyDownloadPreferencesSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (current, incoming) => {
      const merged = {
        ...current,
        alwaysAskDownloadDirectory: incoming.alwaysAskDownloadDirectory,
      };
      if (incoming.defaultDownloadDirectory === undefined) {
        delete merged.defaultDownloadDirectory;
      } else {
        merged.defaultDownloadDirectory = incoming.defaultDownloadDirectory;
      }
      return merged;
    });
  }

  function applyVerboseLoggingSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (current, incoming) => ({
      ...current,
      verboseLogging: incoming.verboseLogging,
    }));
  }

  function applyConfigState(next: RendererSnapshot, mergeConfig: MergeConfig): void {
    const latest = latestSnapshot();
    if (!latest) {
      return;
    }
    applySnapshot({
      ...latest,
      config: mergeConfig(latest.config, next.config),
    });
  }

  return {
    applyConfigSnapshot,
    applyDownloadPreferencesSnapshot,
    applyRowSoftCeilingSnapshot,
    applyVerboseLoggingSnapshot,
  };
}
