import { useSelector } from "@tanstack/react-store";
import {
  requestLifecycleStore,
  type LoadAllRequestState,
  type ObjectDetailsRequestState,
  type PageListRequestState,
  type PreviewRequestState,
  type RequestLifecycleState,
} from "./requestLifecycleStoreCore.js";

export function useRequestLifecycleState(): RequestLifecycleState {
  return useSelector(requestLifecycleStore);
}

export function useLoadAllRequest(): LoadAllRequestState | undefined {
  return useSelector(requestLifecycleStore, (state) => state.loadAllRequest);
}

export function useObjectDetailsRequest(): ObjectDetailsRequestState | undefined {
  return useSelector(requestLifecycleStore, (state) => state.objectDetailsRequest);
}

export function usePageListRequest(): PageListRequestState | undefined {
  return useSelector(requestLifecycleStore, (state) => state.pageListRequest);
}

export function usePreviewRequest(): PreviewRequestState | undefined {
  return useSelector(requestLifecycleStore, (state) => state.previewRequest);
}
