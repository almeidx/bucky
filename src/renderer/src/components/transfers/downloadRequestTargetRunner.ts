import type { BuckyApi } from "../../../../preload/api.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { DownloadRequestIntent } from "./downloadRequestIntentState.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export type DownloadRequestApi = Pick<BuckyApi, "localPathExists" | "startDownload">;

type CheckTargetDownloadRequestIntent = Extract<DownloadRequestIntent, { kind: "check-target" }>;

interface RunDownloadRequestTargetCheckOptions {
  api: DownloadRequestApi;
  intent: CheckTargetDownloadRequestIntent;
  source: DialogSource;
  staleGuards: Pick<DownloadStaleGuards, "closeStaleDownloadDialog">;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function runDownloadRequestTargetCheck({
  api,
  intent,
  source,
  staleGuards,
  setDialog,
  setObjectPage,
}: RunDownloadRequestTargetCheckOptions): Promise<void> {
  let targetExists = false;
  try {
    targetExists = await api.localPathExists(intent.targetPath);
  } catch (error) {
    if (staleGuards.closeStaleDownloadDialog(source)) {
      return;
    }
    setDialog(intent.optionsDialog);
    setObjectPage((current) => ({
      ...current,
      status: downloadTargetCheckFailedStatus(error),
    }));
    return;
  }
  if (staleGuards.closeStaleDownloadDialog(source)) {
    return;
  }
  if (downloadTargetCheckIntent(targetExists) === "open-dialog") {
    setDialog(intent.optionsDialog);
    return;
  }
  try {
    await api.startDownload(intent.startRequest);
  } catch (error) {
    if (staleGuards.closeStaleDownloadDialog(source)) {
      return;
    }
    setObjectPage((current) => ({
      ...current,
      status: downloadStartFailedStatus(error),
    }));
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
