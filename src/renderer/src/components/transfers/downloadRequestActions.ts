import type { BrowseTabState, ObjectRow, RendererSnapshot } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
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
  activeTab?: BrowseTabState;
  api: DownloadRequestApi;
  latestSnapshot(): RendererSnapshot | undefined;
  selectedRows: ObjectRow[];
  staleGuards: Pick<DownloadStaleGuards, "closeStaleDownloadDialog">;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createDownloadRequestActions({
  activeTab,
  api,
  latestSnapshot,
  selectedRows,
  staleGuards,
  setDialog,
  setObjectPage,
}: DownloadRequestActionsOptions): DownloadRequestActions {
  async function requestDownload(
    forceOptions = false,
    rows = selectedRows,
    source = dialogSourceFromTab(activeTab),
  ): Promise<void> {
    if (!source) {
      return;
    }
    const selection = downloadSelectionFromRows(rows);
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
      source,
    });
    if (intent.kind === "open-dialog") {
      setDialog(intent.dialog);
      return;
    }
    await runDownloadRequestTargetCheck({
      api,
      intent,
      source,
      staleGuards,
      setDialog,
      setObjectPage,
    });
  }

  return { requestDownload };
}
