import { useSelector } from "@tanstack/react-store";
import type { RendererSnapshot } from "../../../shared/types.js";
import { rendererSnapshotStore } from "./rendererSnapshotStoreCore.js";

const EMPTY_DIAGNOSTICS: RendererSnapshot["diagnostics"] = [];

export function useRendererDiagnostics(): RendererSnapshot["diagnostics"] {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.diagnostics ?? EMPTY_DIAGNOSTICS,
  );
}

export function useRendererDiagnosticsOpen(): boolean {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.state.layout.diagnosticsOpen ?? false,
  );
}

export function useRendererVerboseLogging(): boolean {
  return useSelector(
    rendererSnapshotStore,
    (state) => state.snapshot?.config.verboseLogging ?? false,
  );
}
