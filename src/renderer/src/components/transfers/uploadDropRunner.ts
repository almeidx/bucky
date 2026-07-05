import type { BuckyApi } from "../../../../preload/api.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { UploadDropPayload } from "./uploadDropState.js";
import {
  droppedUploadInspectionFailedObjectPage,
  droppedUploadNoPathsObjectPage,
} from "./uploadRequestState.js";

export type UploadDropApi = Pick<BuckyApi, "droppedFilePaths">;

export interface UploadDropRunner {
  inspectDroppedUpload(payload: UploadDropPayload, source: DialogSource): Promise<void>;
}

export interface UploadDropRunnerOptions {
  api: UploadDropApi;
  requestUpload(paths?: string[], source?: DialogSource): Promise<void>;
  setObjectPage(update: ObjectPageUpdater): void;
}

export function createUploadDropRunner({
  api,
  requestUpload,
  setObjectPage,
}: UploadDropRunnerOptions): UploadDropRunner {
  async function inspectDroppedUpload(
    payload: UploadDropPayload,
    source: DialogSource,
  ): Promise<void> {
    let paths: string[];
    try {
      paths = await api.droppedFilePaths(payload.files, payload.items);
    } catch (error) {
      setObjectPage((current) => droppedUploadInspectionFailedObjectPage(current, error));
      return;
    }
    if (paths.length === 0) {
      setObjectPage(droppedUploadNoPathsObjectPage);
      return;
    }
    await requestUpload(paths, source);
  }

  return { inspectDroppedUpload };
}
