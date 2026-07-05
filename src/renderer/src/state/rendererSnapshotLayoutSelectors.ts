import { useSelector } from "@tanstack/react-store";
import type { RendererSnapshot } from "../../../shared/types.js";
import { rendererSnapshotStore } from "./rendererSnapshotStoreCore.js";

type WorkspaceLayout = Pick<
  RendererSnapshot["state"]["layout"],
  "inspectorOpen" | "transferDrawerOpen"
>;

const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayout = {
  inspectorOpen: false,
  transferDrawerOpen: false,
};

export function useRendererLayout(): RendererSnapshot["state"]["layout"] | undefined {
  return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.layout);
}

export function useRendererRowSoftCeiling():
  | RendererSnapshot["config"]["rowSoftCeiling"]
  | undefined {
  return useSelector(rendererSnapshotStore, (state) => state.snapshot?.config.rowSoftCeiling);
}

export function useRendererWorkspaceLayout(): WorkspaceLayout {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.state.layout ?? DEFAULT_WORKSPACE_LAYOUT,
  );
}
