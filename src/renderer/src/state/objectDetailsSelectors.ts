import { useSelector } from "@tanstack/react-store";
import type { HeadObjectDetails, PreviewResult } from "../../../shared/types.js";
import { objectDetailsStore, type ObjectDetailsState } from "./objectDetailsStoreCore.js";

export function useObjectDetailsState(): ObjectDetailsState {
  return useSelector(objectDetailsStore);
}

export function useInspectorDetails(): HeadObjectDetails | undefined {
  return useSelector(objectDetailsStore, (state) => state.inspector);
}

export function useObjectPreview(): PreviewResult | undefined {
  return useSelector(objectDetailsStore, (state) => state.preview);
}

export function useObjectPreviewOpen(): boolean {
  return useSelector(objectDetailsStore, (state) => Boolean(state.preview));
}
