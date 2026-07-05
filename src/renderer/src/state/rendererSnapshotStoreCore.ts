import { createStore } from "@tanstack/react-store";
import type { RendererSnapshot } from "../../../shared/types.js";

export interface RendererSnapshotState {
  snapshot?: RendererSnapshot;
}

export type RendererSnapshotUpdater =
  | RendererSnapshot
  | undefined
  | ((current: RendererSnapshot | undefined) => RendererSnapshot | undefined);

export const INITIAL_RENDERER_SNAPSHOT_STATE: RendererSnapshotState = {};

export const rendererSnapshotStore = createStore(INITIAL_RENDERER_SNAPSHOT_STATE, (store) => ({
  resetRendererSnapshot(): void {
    store.setState(() => INITIAL_RENDERER_SNAPSHOT_STATE);
  },
  setRendererSnapshot(update: RendererSnapshotUpdater): void {
    store.setState((state) => {
      const snapshot = typeof update === "function" ? update(state.snapshot) : update;
      if (snapshot === state.snapshot) {
        return state;
      }
      return snapshot === undefined ? INITIAL_RENDERER_SNAPSHOT_STATE : { snapshot };
    });
  },
}));

export function resetRendererSnapshot(): void {
  rendererSnapshotStore.actions.resetRendererSnapshot();
}

export function setRendererSnapshot(update: RendererSnapshotUpdater): void {
  rendererSnapshotStore.actions.setRendererSnapshot(update);
}
