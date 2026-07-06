import { userActionErrorMessage } from "../../utils/appHelpers.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export function connectionImportFailedStatus(error: unknown): string {
  return `Import failed: ${userActionErrorMessage(error)}`;
}

export function connectionImportDiscoveryFailedStatus(error: unknown): string {
  return `Import discovery failed: ${userActionErrorMessage(error)}`;
}

export function connectionImportStatusObjectPage(
  current: ObjectPageState,
  status: string,
): ObjectPageState {
  return {
    ...current,
    status,
  };
}
