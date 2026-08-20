import { userActionErrorMessage } from "../state/appErrorState.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { PageListCancelState } from "../request-guards/requestGuards.js";

export function cancelPageListRequestStatusLabel(cancelState: PageListCancelState): string {
  return cancelState.kind === "prefetch" ? "Cancel next page load" : "Cancel prefix load";
}

export function cancelingPageListObjectPage(
  current: ObjectPageState,
  cancelState: PageListCancelState,
): ObjectPageState {
  return {
    ...current,
    status:
      cancelState.kind === "prefetch" ? "Canceling next page load." : "Canceling prefix load.",
  };
}

export function cancelPageListFailureObjectPage(
  current: ObjectPageState,
  label: string,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `${label} failed: ${userActionErrorMessage(error)}`,
  };
}

export function canceledPageListObjectPage(
  current: ObjectPageState,
  cancelState: PageListCancelState,
): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: cancelState.kind === "prefetch" ? "Next page load canceled." : "Prefix load canceled.",
  };
}

export function stalePrefixRefreshObjectPage(
  current: ObjectPageState,
  staleStatus?: string,
): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: staleStatus ?? "Prefix context changed. Refresh again to continue.",
  };
}
