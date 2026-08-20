import type { ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { ActiveObjectSelection } from "../../state/objectSelectionStoreSelectors.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { initialDownloadRequestIntent } from "./downloadRequestIntentState.js";
import { downloadSelectionFromRows } from "./downloadRequestSelectionState.js";
import {
  runDownloadRequestTargetCheck,
  type DownloadRequestApi,
} from "./downloadRequestTargetRunner.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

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
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createDownloadRequestActions({
  api,
  latestSelection,
  latestSnapshot,
  staleGuards,
  setDialog,
  setObjectPage,
}: DownloadRequestActionsOptions): DownloadRequestActions {
  async function requestDownload(
    forceOptions = false,
    rows?: ObjectRow[],
    source?: DialogSource,
  ): Promise<void> {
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
    await runDownloadRequestTargetCheck({
      api,
      intent,
      source: requestedSource,
      staleGuards,
      setDialog,
      setObjectPage,
    });
  }

  return { requestDownload };
}
