import { userActionErrorMessage } from "../../app/state/appErrorState.js";

export type DownloadTargetCheckIntent = "open-dialog" | "start-default";

export function downloadTargetCheckIntent(targetExists: boolean): DownloadTargetCheckIntent {
  return targetExists ? "open-dialog" : "start-default";
}

export function downloadTargetCheckFailedStatus(error: unknown): string {
  return `Download target check failed: ${userActionErrorMessage(error)}`;
}

export function downloadStartFailedStatus(error: unknown): string {
  return `Download start failed: ${userActionErrorMessage(error)}`;
}
