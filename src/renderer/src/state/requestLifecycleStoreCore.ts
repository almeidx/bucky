import { createStore } from "@tanstack/react-store";

export interface LoadAllRequestState {
  requestId: string;
  loadedCount: number;
  canceling: boolean;
}

export interface PageListRequestState {
  requestId: string;
  kind: "refresh" | "prefetch";
  canceling: boolean;
}

export interface PreviewRequestState {
  requestId: string;
  key: string;
  canceling: boolean;
}

export interface RequestLifecycleState {
  loadAllRequest?: LoadAllRequestState;
  pageListRequest?: PageListRequestState;
  previewRequest?: PreviewRequestState;
}

export type RequestUpdater<T extends object> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export const INITIAL_REQUEST_LIFECYCLE_STATE: RequestLifecycleState = {};

export const requestLifecycleStore = createStore(INITIAL_REQUEST_LIFECYCLE_STATE, (store) => ({
  setLoadAllRequest(update: RequestUpdater<LoadAllRequestState>): void {
    store.setState((state) => {
      const loadAllRequest = resolveRequestUpdate(state.loadAllRequest, update);
      return loadAllRequest === state.loadAllRequest ? state : { ...state, loadAllRequest };
    });
  },
  setPageListRequest(update: RequestUpdater<PageListRequestState>): void {
    store.setState((state) => {
      const pageListRequest = resolveRequestUpdate(state.pageListRequest, update);
      return pageListRequest === state.pageListRequest ? state : { ...state, pageListRequest };
    });
  },
  setPreviewRequest(update: RequestUpdater<PreviewRequestState>): void {
    store.setState((state) => {
      const previewRequest = resolveRequestUpdate(state.previewRequest, update);
      return previewRequest === state.previewRequest ? state : { ...state, previewRequest };
    });
  },
  resetRequestLifecycle(): void {
    store.setState(() => INITIAL_REQUEST_LIFECYCLE_STATE);
  },
}));

export function setLoadAllRequest(update: RequestUpdater<LoadAllRequestState>): void {
  requestLifecycleStore.actions.setLoadAllRequest(update);
}

export function setPageListRequest(update: RequestUpdater<PageListRequestState>): void {
  requestLifecycleStore.actions.setPageListRequest(update);
}

export function setPreviewRequest(update: RequestUpdater<PreviewRequestState>): void {
  requestLifecycleStore.actions.setPreviewRequest(update);
}

export function resetRequestLifecycle(): void {
  requestLifecycleStore.actions.resetRequestLifecycle();
}

function resolveRequestUpdate<T extends object>(
  current: T | undefined,
  update: RequestUpdater<T>,
): T | undefined {
  return typeof update === "function" ? update(current) : update;
}
