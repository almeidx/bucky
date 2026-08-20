import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, LocalUploadEntry } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { createUploadActionRunner, type UploadActionRunnerApi } from "./uploadActionRunner.js";
import { useUploadDropActions, type UploadDropActions } from "./useUploadDropActions.js";

export type UploadApi = UploadActionRunnerApi & Pick<BuckyApi, "droppedFilePaths">;

interface UploadActionsOptions {
  activeTab?: BrowseTabState;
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
  activeTab,
  api,
  latestActiveTab,
  latestDialog,
  setDialog,
  setDraggingUpload,
  setObjectPage,
}: UploadActionsOptions): UploadActions {
  const uploadActionRunner = createUploadActionRunner({
    activeTab,
    api,
    latestActiveTab,
    latestDialog,
    setDialog,
    setObjectPage,
  });
  const uploadDropActions = useUploadDropActions({
    activeTab,
    api,
    requestUpload: uploadActionRunner.requestUpload,
    setDraggingUpload,
    setObjectPage,
  });

  return {
    confirmUpload: uploadActionRunner.confirmUpload,
    ...uploadDropActions,
    requestUpload: uploadActionRunner.requestUpload,
  };
}
