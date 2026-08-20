import type { BrowseTabState, LocalUploadEntry } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  runUploadConfirmAction,
  type UploadConfirmActionApi,
} from "./uploadConfirmActionRunner.js";
import {
  runUploadRequestAction,
  type UploadRequestActionApi,
} from "./uploadRequestActionRunner.js";
import { createUploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadActionRunnerApi = UploadRequestActionApi & UploadConfirmActionApi;

interface UploadActionRunnerOptions {
  activeTab?: BrowseTabState;
  api: UploadActionRunnerApi;
  dialog: DialogState;
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface UploadActionRunner {
  confirmUpload(): Promise<void>;
  requestUpload(entries?: LocalUploadEntry[], source?: DialogSource): Promise<void>;
}

export function createUploadActionRunner({
  activeTab,
  api,
  dialog,
  latestActiveTab,
  setDialog,
  setObjectPage,
}: UploadActionRunnerOptions): UploadActionRunner {
  const staleGuards = createUploadStaleGuards({
    latestActiveTab,
    setDialog,
    setObjectPage,
  });

  async function requestUpload(
    entries?: LocalUploadEntry[],
    source = dialogSourceFromTab(activeTab),
  ): Promise<void> {
    await runUploadRequestAction({
      api,
      entries,
      setDialog,
      setObjectPage,
      source,
      staleGuards,
    });
  }

  async function confirmUpload(): Promise<void> {
    await runUploadConfirmAction({
      api,
      dialog,
      latestActiveTab,
      setDialog,
      setObjectPage,
      staleGuards,
    });
  }

  return {
    confirmUpload,
    requestUpload,
  };
}
