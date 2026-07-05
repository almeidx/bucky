import { useSelector } from "@tanstack/react-store";
import type { RendererSnapshot } from "../../../shared/types.js";
import { rendererSnapshotStore, type RendererSnapshotState } from "./rendererSnapshotStoreCore.js";

export function useRendererSnapshotState(): RendererSnapshotState {
  return useSelector(rendererSnapshotStore);
}

export function useRendererSnapshot(): RendererSnapshot | undefined {
  return useSelector(rendererSnapshotStore, (state) => state.snapshot);
}
