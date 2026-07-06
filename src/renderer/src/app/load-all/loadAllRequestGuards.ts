import type {
  CurrentRef,
  LoadAllCancelState,
  LoadAllRequestUpdater,
} from "../request-guards/requestGuardTypes.js";

interface LoadAllRequestGuardsOptions {
  loadAllCancelRef: CurrentRef<LoadAllCancelState | undefined>;
  setLoadAllRequest(update: LoadAllRequestUpdater): void;
}

export function createLoadAllRequestGuards({
  loadAllCancelRef,
  setLoadAllRequest,
}: LoadAllRequestGuardsOptions) {
  function beginLoadAllRequest(rowsLoaded: number): LoadAllCancelState {
    const cancelState: LoadAllCancelState = {
      canceled: false,
      rowsLoaded,
    };
    loadAllCancelRef.current = cancelState;
    return cancelState;
  }

  function setLoadAllPageRequest(
    cancelState: LoadAllCancelState,
    requestId: string,
    rowsLoaded: number,
  ): void {
    cancelState.requestId = requestId;
    cancelState.rowsLoaded = rowsLoaded;
    setLoadAllRequest({ requestId, loadedCount: rowsLoaded, canceling: false });
  }

  function invalidateLoadAllRequest(): void {
    loadAllCancelRef.current = undefined;
    setLoadAllRequest(undefined);
  }

  function isCurrentLoadAllRequest(cancelState: LoadAllCancelState): boolean {
    return loadAllCancelRef.current === cancelState;
  }

  function cancelLoadAllRequest(): LoadAllCancelState | undefined {
    const cancelState = loadAllCancelRef.current;
    if (!cancelState) {
      return undefined;
    }
    cancelState.canceled = true;
    setLoadAllRequest((current) => (current ? { ...current, canceling: true } : current));
    return cancelState;
  }

  function finishLoadAllRequest(cancelState: LoadAllCancelState): void {
    if (loadAllCancelRef.current === cancelState) {
      loadAllCancelRef.current = undefined;
      setLoadAllRequest(undefined);
    }
  }

  return {
    beginLoadAllRequest,
    cancelLoadAllRequest,
    finishLoadAllRequest,
    invalidateLoadAllRequest,
    isCurrentLoadAllRequest,
    setLoadAllPageRequest,
  };
}
