import { userActionErrorMessage } from "../../../utils/appHelpers.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export const STALE_PREFIX_NAVIGATION_STATUS =
  "Navigation context changed. Repeat the navigation to continue.";

export function stalePrefixNavigationObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_PREFIX_NAVIGATION_STATUS,
  };
}

export function failedPrefixNavigationObjectPage(
  current: ObjectPageState,
  failureLabel: string,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `${failureLabel}: ${userActionErrorMessage(error)}`,
  };
}
