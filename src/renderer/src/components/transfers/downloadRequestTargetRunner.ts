import type { BuckyApi } from "../../../../preload/api.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { DownloadAttemptState } from "../../state/requestLifecycleStore.js";
import type { DownloadRequestIntent } from "./downloadRequestIntentState.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";
import { advanceDownloadAttempt, finishDownloadAttempt } from "./downloadAttemptLifecycle.js";

export type DownloadRequestApi = Pick<BuckyApi, "localPathExists" | "startDownload">;

type CheckTargetDownloadRequestIntent = Extract<DownloadRequestIntent, { kind: "check-target" }>;

interface RunDownloadRequestTargetCheckOptions {
  api: DownloadRequestApi;
  attempt: DownloadAttemptState;
  intent: CheckTargetDownloadRequestIntent;
  source: DialogSource;
  staleGuards: Pick<DownloadStaleGuards, "closeStaleDownloadDialog">;
  setDialog(update: DialogStateUpdater): void;
}

export async function runDownloadRequestTargetCheck({
  api,
  attempt,
  intent,
  source,
  staleGuards,
  setDialog,
}: RunDownloadRequestTargetCheckOptions): Promise<void> {
  try {
    let targetExists = false;
    try {
      targetExists = await api.localPathExists(intent.targetPath);
    } catch (error) {
      if (staleGuards.closeStaleDownloadDialog(source)) {
        return;
      }
      const failure = downloadTargetCheckFailedStatus(error);
      setDialog({ ...intent.optionsDialog, error: failure });
      return;
    }
    if (staleGuards.closeStaleDownloadDialog(source)) {
      return;
    }
    if (downloadTargetCheckIntent(targetExists) === "open-dialog") {
      setDialog(intent.optionsDialog);
      return;
    }
    advanceDownloadAttempt(attempt, "starting");
    try {
      await api.startDownload(intent.startRequest);
    } catch (error) {
      if (staleGuards.closeStaleDownloadDialog(source)) {
        return;
      }
      const failure = downloadStartFailedStatus(error);
      setDialog({ ...intent.optionsDialog, error: failure });
    }
  } finally {
    finishDownloadAttempt(attempt);
  }
}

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
