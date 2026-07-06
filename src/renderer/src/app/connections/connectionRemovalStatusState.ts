import { userActionErrorMessage } from "../../utils/appHelpers.js";

export const STALE_CONNECTION_REMOVAL_CLEANUP_STATUS =
  "Tab context changed. Repeat the tab action to continue.";

export function connectionRemovalFailedStatus(error: unknown): string {
  return `Connection removal failed: ${userActionErrorMessage(error)}`;
}

export function connectionRemovalCleanupFailedStatus(error: unknown): string {
  return `Connection removal cleanup failed: ${userActionErrorMessage(error)}`;
}
