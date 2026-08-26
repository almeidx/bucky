import type { ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { initialDownloadRequestIntent } from "./downloadRequestIntentState.js";
import { downloadSelectionFromRows } from "./downloadRequestSelectionState.js";
import {
  runDownloadRequestTargetCheck,
  type DownloadRequestApi,
} from "./downloadRequestTargetRunner.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";
import { beginDownloadAttempt } from "./downloadAttemptLifecycle.js";
import { getDownloadAttempt } from "../../state/requestLifecycleStore.js";

export type { DownloadRequestApi } from "./downloadRequestTargetRunner.js";

export interface DownloadRequestActions {
  requestDownload(forceOptions?: boolean, rows?: ObjectRow[], source?: DialogSource): Promise<void>;
}

interface DownloadRequestActionsOptions {
  api: DownloadRequestApi;
  latestSelection(): ActiveObjectSelection;
  latestSnapshot(): RendererSnapshot | undefined;
  staleGuards: Pick<DownloadStaleGuards, "closeStaleDownloadDialog">;
  setDialog(update: DialogStateUpdater): void;
}

export function createDownloadRequestActions({
  api,
  latestSelection,
  latestSnapshot,
  staleGuards,
  setDialog,
}: DownloadRequestActionsOptions): DownloadRequestActions {
  async function requestDownload(
    forceOptions = false,
    rows?: ObjectRow[],
    source?: DialogSource,
  ): Promise<void> {
    if (getDownloadAttempt()) {
      return;
    }
    const target = latestSelection();
    const requestedRows = rows ?? target.selectedRows;
    const requestedSource = source ?? dialogSourceFromTab(target.activeTab);
    if (!requestedSource) {
      return;
    }
    const selection = downloadSelectionFromRows(requestedRows);
    if (!selection) {
      return;
    }
    const snapshot = latestSnapshot();
    const defaultDestination = snapshot?.config.defaultDownloadDirectory ?? "";
    const intent = initialDownloadRequestIntent({
      alwaysAskDownloadDirectory: snapshot?.config.alwaysAskDownloadDirectory,
      defaultDestination,
      forceOptions,
      selection,
      source: requestedSource,
    });
    if (intent.kind === "open-dialog") {
      setDialog(intent.dialog);
      return;
    }
    const attempt = beginDownloadAttempt("checking-target");
    if (!attempt) {
      return;
    }
    await runDownloadRequestTargetCheck({
      api,
      attempt,
      intent,
      source: requestedSource,
      staleGuards,
      setDialog,
    });
  }

  return { requestDownload };
}
