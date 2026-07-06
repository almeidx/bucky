import { userActionErrorMessage } from "../../../utils/appHelpers.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export const STALE_VIEW_STATE_STATUS = "View state changed. Repeat the action to continue.";

export function staleViewStateObjectPage(
  current: ObjectPageState,
  status = STALE_VIEW_STATE_STATUS,
): ObjectPageState {
  return {
    ...current,
    loading: false,
    status,
  };
}

export function failedViewStateObjectPage(
  current: ObjectPageState,
  failureLabel: string,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `${failureLabel}: ${userActionErrorMessage(error)}`,
  };
}
