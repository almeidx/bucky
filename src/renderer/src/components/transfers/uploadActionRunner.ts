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
import {
  createUploadRequestSequence,
  type UploadRequestSequence,
  type UploadRequestTicket,
} from "./uploadRequestSequence.js";
import { createUploadStaleGuards, type UploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadActionRunnerApi = UploadRequestActionApi & UploadConfirmActionApi;

interface UploadActionRunnerOptions {
  api: UploadActionRunnerApi;
  latestActiveTab(): BrowseTabState | undefined;
  latestDialog(): DialogState;
  requestSequence?: UploadRequestSequence;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface UploadActionRunner {
  confirmUpload(): Promise<void>;
  requestUpload(
    entries?: LocalUploadEntry[],
    source?: DialogSource,
    request?: UploadRequestTicket,
  ): Promise<void>;
  requestSequence: UploadRequestSequence;
  staleGuards: UploadStaleGuards;
}

export function createUploadActionRunner({
  api,
  latestActiveTab,
  latestDialog,
  requestSequence = createUploadRequestSequence(),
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
    source = dialogSourceFromTab(latestActiveTab()),
    request?: UploadRequestTicket,
  ): Promise<void> {
    if (!source) {
      return;
    }
    await runUploadRequestAction({
      api,
      entries,
      request: request ?? requestSequence.begin(source),
      requestSequence,
      setDialog,
      setObjectPage,
      staleGuards,
    });
  }

  async function confirmUpload(): Promise<void> {
    await runUploadConfirmAction({
      api,
      dialog: latestDialog(),
      latestActiveTab,
      setDialog,
      setObjectPage,
      staleGuards,
    });
  }

  return {
    confirmUpload,
    requestUpload,
    requestSequence,
    staleGuards,
  };
}
