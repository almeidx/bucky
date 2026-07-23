import {
  setFocusedRowId,
  setSelectedIndexAnchor,
  useFocusedRowId,
  useSelectedIndexAnchor,
} from "../../state/objectListFocusStore.js";
import {
  setLoadAllRequest,
  setObjectDetailsRequest,
  setPageListRequest,
  useLoadAllRequest,
  useObjectDetailsRequest,
  usePageListRequest,
  usePreviewRequest,
  type LoadAllRequestState,
  type ObjectDetailsRequestState,
  type PageListRequestState,
  type PreviewRequestState,
} from "../../state/requestLifecycleStore.js";

export interface BrowserRequestControllerStateSnapshot {
  focusedRowId: string | undefined;
  loadAllRequest: LoadAllRequestState | undefined;
  objectDetailsRequest: ObjectDetailsRequestState | undefined;
  pageListRequest: PageListRequestState | undefined;
  previewRequest: PreviewRequestState | undefined;
  selectedIndexAnchor: number | undefined;
}

export interface BrowserRequestControllerStoreAccess {
  setFocusedRowId: typeof setFocusedRowId;
  setLoadAllRequest: typeof setLoadAllRequest;
  setObjectDetailsRequest: typeof setObjectDetailsRequest;
  setPageListRequest: typeof setPageListRequest;
  setSelectedIndexAnchor: typeof setSelectedIndexAnchor;
  state: BrowserRequestControllerStateSnapshot;
}

export function useBrowserRequestControllerState(): BrowserRequestControllerStoreAccess {
  const focusedRowId = useFocusedRowId();
  const selectedIndexAnchor = useSelectedIndexAnchor();
  const loadAllRequest = useLoadAllRequest();
  const objectDetailsRequest = useObjectDetailsRequest();
  const pageListRequest = usePageListRequest();
  const previewRequest = usePreviewRequest();

  return {
    setFocusedRowId,
    setLoadAllRequest,
    setObjectDetailsRequest,
    setPageListRequest,
    setSelectedIndexAnchor,
    state: {
      focusedRowId,
      loadAllRequest,
      objectDetailsRequest,
      pageListRequest,
      previewRequest,
      selectedIndexAnchor,
    },
  };
}
