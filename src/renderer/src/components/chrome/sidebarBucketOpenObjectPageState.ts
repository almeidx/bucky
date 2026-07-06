import { userActionErrorMessage } from "../../utils/appHelpers.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";

export function bucketNewTabFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Open bucket in new tab failed: ${userActionErrorMessage(error)}`,
  };
}

export function staleBucketNewTabObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_TAB_ACTIVATION_STATUS,
  };
}
