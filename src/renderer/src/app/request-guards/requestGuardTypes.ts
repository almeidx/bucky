import type {
  LoadAllRequestState,
  PageListRequestState,
} from "../../state/requestLifecycleStore.js";

export interface CurrentRef<T> {
  current: T;
}

export interface LoadAllCancelState {
  requestId?: string;
  canceled: boolean;
  rowsLoaded: number;
}

export interface PageListCancelState {
  requestId: string;
  kind: "refresh" | "prefetch";
  canceled: boolean;
}

export interface PageListRequestOptions {
  allowRefreshSupersession?: boolean;
}

export type LoadAllRequestUpdater =
  | LoadAllRequestState
  | undefined
  | ((current: LoadAllRequestState | undefined) => LoadAllRequestState | undefined);

export type PageListRequestUpdater =
  | PageListRequestState
  | undefined
  | ((current: PageListRequestState | undefined) => PageListRequestState | undefined);

export interface RequestGuardsOptions {
  setLoadAllRequest(update: LoadAllRequestUpdater): void;
  setPageListRequest(update: PageListRequestUpdater): void;
}
