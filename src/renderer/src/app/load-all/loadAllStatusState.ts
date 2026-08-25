import type { ObjectPageState } from "../../state/objectPageStore.js";

export const STALE_LOAD_ALL_STATUS =
  "Load all context changed. Open the load-all action again to continue.";

export function loadingLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    continuationMessage: undefined,
    continuationStatus: undefined,
    loading: true,
    status: "Loading all rows.",
  };
}

export function cancelingLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
  return { ...current, status: "Canceling load all." };
}

export function loadAllCancelFailureObjectPage(
  current: ObjectPageState,
  label: string,
  message: string,
): ObjectPageState {
  return { ...current, status: `${label} failed: ${message}` };
}

export function staleLoadAllObjectPage(current: ObjectPageState): ObjectPageState {
  return { ...current, loading: false, status: STALE_LOAD_ALL_STATUS };
}
