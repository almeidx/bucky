import { useSelector } from "@tanstack/react-store";
import type { RendererSnapshot } from "../../../shared/types.js";
import { rendererSnapshotStore } from "./rendererSnapshotStoreCore.js";

const EMPTY_CAPABILITY_WARNINGS: RendererSnapshot["capabilities"]["warnings"] = [];

export function useRendererCapabilityWarnings(): RendererSnapshot["capabilities"]["warnings"] {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.capabilities.warnings ?? EMPTY_CAPABILITY_WARNINGS,
  );
}

export function useRendererDesktopIntegration():
  | RendererSnapshot["capabilities"]["desktopIntegration"]
  | undefined {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.capabilities.desktopIntegration,
  );
}

export function useRendererKeyringAvailable():
  | RendererSnapshot["capabilities"]["keyringAvailable"]
  | undefined {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.capabilities.keyringAvailable,
  );
}

export function useRendererImportAvailable(): boolean {
  return useSelector(
    rendererSnapshotStore,
    (state) =>
      Boolean(state.snapshot?.capabilities.importAwsReadable) ||
      Boolean(state.snapshot?.capabilities.importRcloneReadable),
  );
}

export function useRendererImportAwsReadable(): boolean {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.capabilities.importAwsReadable ?? false,
  );
}

export function useRendererImportRcloneReadable(): boolean {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.capabilities.importRcloneReadable ?? false,
  );
}
