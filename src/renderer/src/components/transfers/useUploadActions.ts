import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, LocalUploadEntry } from "../../../../shared/types.js";
import { useState } from "react";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createUploadActionRunner, type UploadActionRunnerApi } from "./uploadActionRunner.js";
import { useUploadDropActions, type UploadDropActions } from "./useUploadDropActions.js";
import {
  createUploadRequestSequence,
  type UploadRequestSequence,
} from "./uploadRequestSequence.js";

export type UploadApi = UploadActionRunnerApi & Pick<BuckyApi, "droppedFilePaths">;

interface UploadActionsOptions {
  api: UploadApi;
  latestActiveTab(): BrowseTabState | undefined;
  latestDialog(): DialogState;
  setDialog(update: DialogStateUpdater): void;
  setDraggingUpload(update: boolean): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface UploadActions extends UploadDropActions {
  confirmUpload(): Promise<void>;
  requestUpload(entries?: LocalUploadEntry[], source?: DialogSource): Promise<void>;
}

export function useUploadActions({
  api,
  latestActiveTab,
  latestDialog,
  setDialog,
  setDraggingUpload,
  setObjectPage,
}: UploadActionsOptions): UploadActions {
  const [requestSequence] = useState<UploadRequestSequence>(createUploadRequestSequence);
  const uploadActionRunner = createUploadActionRunner({
    api,
    latestActiveTab,
    latestDialog,
    requestSequence,
    setDialog,
    setObjectPage,
  });
  const uploadDropActions = useUploadDropActions({
    latestActiveTab,
    api,
    requestUpload: uploadActionRunner.requestUpload,
    requestSequence: uploadActionRunner.requestSequence,
    setDraggingUpload,
    setObjectPage,
    staleGuards: uploadActionRunner.staleGuards,
  });

  return {
    confirmUpload: uploadActionRunner.confirmUpload,
    ...uploadDropActions,
    requestUpload: uploadActionRunner.requestUpload,
  };
}
