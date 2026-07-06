import type { RendererSnapshot } from "../../../../shared/types.js";
import type { AppStoreSnapshotActions, MutableValueRef } from "./appStoreLifecycleTypes.js";

export interface AppStoreSnapshotActionOptions {
  rendererSnapshotMountedRef: MutableValueRef<boolean>;
  snapshot?: RendererSnapshot;
  snapshotRef: MutableValueRef<RendererSnapshot | undefined>;
}

export interface AppStoreSnapshotActionDependencies {
  applySnapshot(next: RendererSnapshot): void;
  latestSnapshot(): RendererSnapshot | undefined;
}

export type AppStoreSnapshotAccess = Pick<
  AppStoreSnapshotActions,
  "applySnapshot" | "isRendererSnapshotMounted" | "latestActiveTab" | "latestSnapshot"
>;

export type AppStoreStateSnapshotActions = Pick<
  AppStoreSnapshotActions,
  "applyLayoutState" | "applyTabState"
>;

export type AppStoreConfigSnapshotActions = Pick<
  AppStoreSnapshotActions,
  | "applyConfigSnapshot"
  | "applyDownloadPreferencesSnapshot"
  | "applyRowSoftCeilingSnapshot"
  | "applyVerboseLoggingSnapshot"
>;
