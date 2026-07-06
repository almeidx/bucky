import {
  setFocusedRowId,
  setSelectedIndexAnchor,
  useFocusedRowId,
  useSelectedIndexAnchor,
} from "../../state/objectListFocusStore.js";
import {
  setLoadAllRequest,
  setPageListRequest,
  useLoadAllRequest,
  usePageListRequest,
  usePreviewRequest,
  type LoadAllRequestState,
  type PageListRequestState,
  type PreviewRequestState,
} from "../../state/requestLifecycleStore.js";

export interface BrowserRequestControllerStateSnapshot {
  focusedRowId: string | undefined;
  loadAllRequest: LoadAllRequestState | undefined;
  pageListRequest: PageListRequestState | undefined;
  previewRequest: PreviewRequestState | undefined;
  selectedIndexAnchor: number | undefined;
}

export interface BrowserRequestControllerStoreAccess {
  setFocusedRowId: typeof setFocusedRowId;
  setLoadAllRequest: typeof setLoadAllRequest;
  setPageListRequest: typeof setPageListRequest;
  setSelectedIndexAnchor: typeof setSelectedIndexAnchor;
  state: BrowserRequestControllerStateSnapshot;
}

export function useBrowserRequestControllerState(): BrowserRequestControllerStoreAccess {
  const focusedRowId = useFocusedRowId();
  const selectedIndexAnchor = useSelectedIndexAnchor();
  const loadAllRequest = useLoadAllRequest();
  const pageListRequest = usePageListRequest();
  const previewRequest = usePreviewRequest();

  return {
    setFocusedRowId,
    setLoadAllRequest,
    setPageListRequest,
    setSelectedIndexAnchor,
    state: {
      focusedRowId,
      loadAllRequest,
      pageListRequest,
      previewRequest,
      selectedIndexAnchor,
    },
  };
}
