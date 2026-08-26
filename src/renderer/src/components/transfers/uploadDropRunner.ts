import type { BuckyApi } from "../../../../preload/api.js";
import type { LocalUploadEntry } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import type { UploadDropPayload } from "./uploadDropState.js";
import {
  droppedUploadInspectionFailedObjectPage,
  droppedUploadNoPathsObjectPage,
} from "./uploadRequestState.js";
import type { UploadRequestSequence, UploadRequestTicket } from "./uploadRequestSequence.js";
import type { UploadStaleGuards } from "./uploadStaleGuards.js";

export type UploadDropApi = Pick<BuckyApi, "droppedFilePaths">;

export interface UploadDropRunner {
  inspectDroppedUpload(payload: UploadDropPayload, source: DialogSource): Promise<void>;
}

export interface UploadDropRunnerOptions {
  api: UploadDropApi;
  requestSequence: UploadRequestSequence;
  requestUpload(
    entries?: LocalUploadEntry[],
    source?: DialogSource,
    request?: UploadRequestTicket,
  ): Promise<void>;
  setObjectPage(update: ObjectPageUpdater): void;
  staleGuards: UploadStaleGuards;
}

export function createUploadDropRunner({
  api,
  requestSequence,
  requestUpload,
  setObjectPage,
  staleGuards,
}: UploadDropRunnerOptions): UploadDropRunner {
  async function inspectDroppedUpload(
    payload: UploadDropPayload,
    source: DialogSource,
  ): Promise<void> {
    const request = requestSequence.begin(source);
    let entries: LocalUploadEntry[];
    try {
      entries = await api.droppedFilePaths(payload.files, payload.items);
    } catch (error) {
      if (!requestSequence.isLatest(request) || staleGuards.closeStaleUploadDialog(source)) {
        return;
      }
      setObjectPage((current) => droppedUploadInspectionFailedObjectPage(current, error));
      return;
    }
    if (!requestSequence.isLatest(request) || staleGuards.closeStaleUploadDialog(source)) {
      return;
    }
    if (entries.length === 0) {
      setObjectPage(droppedUploadNoPathsObjectPage);
      return;
    }
    await requestUpload(entries, source, request);
  }

  return { inspectDroppedUpload };
}
