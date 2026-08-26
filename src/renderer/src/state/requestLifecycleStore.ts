import { createStore, useSelector } from "@tanstack/react-store";
import type { ConnectionId } from "../../../shared/types.js";
import type { DialogSource } from "./dialogSources.js";

export interface FolderSizePrefixRequestState {
  batchId: number;
  key: string;
  requestId: number;
  rowId: string;
  source: DialogSource;
}

export interface FolderSizeBatchRequestState {
  completedCount: number;
  prefixCount: number;
  requestId: number;
  source: DialogSource;
}

export interface LoadAllRequestState {
  requestId: string;
  loadedCount: number;
  canceling: boolean;
}

export interface PageListRequestState {
  requestId: string;
  kind: "refresh" | "prefetch";
  canceling: boolean;
  allowRefreshSupersession?: boolean;
}

export interface PreviewRequestState {
  requestId: string;
  key: string;
  canceling: boolean;
}

export type DownloadAttemptPhase =
  | "checking-target"
  | "choosing-directory"
  | "choosing-file"
  | "saving-preferences"
  | "starting";

export interface DownloadAttemptState {
  requestId: number;
  phase: DownloadAttemptPhase;
}

interface ObjectDetailsRequestTarget {
  requestId: number;
  connectionId: ConnectionId;
  bucket: string;
  key: string;
}

export type ObjectDetailsRequestState = ObjectDetailsRequestTarget &
  (
    | {
        status: "loading";
      }
    | {
        status: "error";
        message: string;
      }
  );

export interface RequestLifecycleState {
  downloadAttempt?: DownloadAttemptState;
  folderSizeBatchRequest?: FolderSizeBatchRequestState;
  folderSizePrefixRequests?: readonly FolderSizePrefixRequestState[];
  loadAllRequest?: LoadAllRequestState;
  objectDetailsRequest?: ObjectDetailsRequestState;
  pageListRequest?: PageListRequestState;
  previewRequest?: PreviewRequestState;
}

export type RequestUpdater<T extends object> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export const INITIAL_REQUEST_LIFECYCLE_STATE: RequestLifecycleState = {};

export const requestLifecycleStore = createStore(INITIAL_REQUEST_LIFECYCLE_STATE, (store) => ({
  setFolderSizeBatchRequest(update: RequestUpdater<FolderSizeBatchRequestState>): void {
    store.setState((state) => {
      const folderSizeBatchRequest = resolveRequestUpdate(state.folderSizeBatchRequest, update);
      return folderSizeBatchRequest === state.folderSizeBatchRequest
        ? state
        : { ...state, folderSizeBatchRequest };
    });
  },
  setDownloadAttempt(update: RequestUpdater<DownloadAttemptState>): void {
    store.setState((state) => {
      const downloadAttempt = resolveRequestUpdate(state.downloadAttempt, update);
      return downloadAttempt === state.downloadAttempt ? state : { ...state, downloadAttempt };
    });
  },
  setFolderSizePrefixRequests(
    update: RequestUpdater<readonly FolderSizePrefixRequestState[]>,
  ): void {
    store.setState((state) => {
      const folderSizePrefixRequests = resolveRequestUpdate(state.folderSizePrefixRequests, update);
      return folderSizePrefixRequests === state.folderSizePrefixRequests
        ? state
        : { ...state, folderSizePrefixRequests };
    });
  },
  setLoadAllRequest(update: RequestUpdater<LoadAllRequestState>): void {
    store.setState((state) => {
      const loadAllRequest = resolveRequestUpdate(state.loadAllRequest, update);
      return loadAllRequest === state.loadAllRequest ? state : { ...state, loadAllRequest };
    });
  },
  setObjectDetailsRequest(update: RequestUpdater<ObjectDetailsRequestState>): void {
    store.setState((state) => {
      const objectDetailsRequest = resolveRequestUpdate(state.objectDetailsRequest, update);
      return objectDetailsRequest === state.objectDetailsRequest
        ? state
        : { ...state, objectDetailsRequest };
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

export function setFolderSizeBatchRequest(
  update: RequestUpdater<FolderSizeBatchRequestState>,
): void {
  requestLifecycleStore.actions.setFolderSizeBatchRequest(update);
}

export function setDownloadAttempt(update: RequestUpdater<DownloadAttemptState>): void {
  requestLifecycleStore.actions.setDownloadAttempt(update);
}

export function setFolderSizePrefixRequests(
  update: RequestUpdater<readonly FolderSizePrefixRequestState[]>,
): void {
  requestLifecycleStore.actions.setFolderSizePrefixRequests(update);
}

export function setLoadAllRequest(update: RequestUpdater<LoadAllRequestState>): void {
  requestLifecycleStore.actions.setLoadAllRequest(update);
}

export function setObjectDetailsRequest(update: RequestUpdater<ObjectDetailsRequestState>): void {
  requestLifecycleStore.actions.setObjectDetailsRequest(update);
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

export function useRequestLifecycleState(): RequestLifecycleState {
  return useSelector(requestLifecycleStore);
}

export function getDownloadAttempt(): DownloadAttemptState | undefined {
  return requestLifecycleStore.state.downloadAttempt;
}

export function useDownloadAttempt(): DownloadAttemptState | undefined {
  return useSelector(requestLifecycleStore, (state) => state.downloadAttempt);
}

export function getFolderSizeBatchRequest(): FolderSizeBatchRequestState | undefined {
  return requestLifecycleStore.state.folderSizeBatchRequest;
}

export function getFolderSizePrefixRequests(): readonly FolderSizePrefixRequestState[] {
  return requestLifecycleStore.state.folderSizePrefixRequests ?? [];
}

export function useFolderSizeRequestLifecycle(): Pick<
  RequestLifecycleState,
  "folderSizeBatchRequest" | "folderSizePrefixRequests"
> {
  return useSelector(requestLifecycleStore, (state) => ({
    folderSizeBatchRequest: state.folderSizeBatchRequest,
    folderSizePrefixRequests: state.folderSizePrefixRequests,
  }));
}

export function useLoadAllRequest(): LoadAllRequestState | undefined {
  return useSelector(requestLifecycleStore, (state) => state.loadAllRequest);
}

export function getObjectDetailsRequest(): ObjectDetailsRequestState | undefined {
  return requestLifecycleStore.state.objectDetailsRequest;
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

export function isPreviewRequestOpen(): boolean {
  return Boolean(requestLifecycleStore.state.previewRequest);
}

export function usePreviewPending(): boolean {
  return useSelector(requestLifecycleStore, (state) => Boolean(state.previewRequest));
}
