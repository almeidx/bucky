import type { DialogSource } from "../../state/dialogSources.js";
import { loadAllProgressObjectPage } from "./loadAllProgressState.js";
import { loadingLoadAllObjectPage } from "./loadAllStatusState.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";
import { handleLoadAllError } from "./loadAllRunnerFailure.js";
import {
  stopForCanceledLoadAllRequest,
  stopForRowSoftCeiling,
  stopForStaleLoadAllSource,
  stopForSupersededLoadAllRequest,
} from "./loadAllRunnerGuards.js";
import { requestNextLoadAllPage } from "./loadAllRunnerPageRequest.js";
import { loadAllProgressFromPage, mergeLoadAllProgress } from "./loadAllRunnerProgress.js";

export async function continueLoadAllRows(
  source: DialogSource,
  dependencies: LoadAllRunnerDependencies,
): Promise<boolean> {
  let progress = loadAllProgressFromPage(dependencies.page);
  const cancelState = dependencies.loadAllRequests.beginLoadAllRequest(progress.rows.length);
  dependencies.setObjectPage(loadingLoadAllObjectPage);
  try {
    while (progress.continuationToken) {
      if (stopForSupersededLoadAllRequest(cancelState, dependencies)) {
        return false;
      }
      if (stopForCanceledLoadAllRequest(progress, cancelState, dependencies)) {
        return false;
      }
      if (stopForRowSoftCeiling(progress, dependencies)) {
        return false;
      }
      const result = await requestNextLoadAllPage(source, progress, cancelState, dependencies);
      if (stopForSupersededLoadAllRequest(cancelState, dependencies)) {
        return false;
      }
      if (stopForStaleLoadAllSource(source, dependencies)) {
        return false;
      }
      if (stopForCanceledLoadAllRequest(progress, cancelState, dependencies)) {
        return false;
      }
      progress = mergeLoadAllProgress(progress, result);
      dependencies.updateVisibleBucketStatus(source.bucket, "verified");
      if (stopForRowSoftCeiling(progress, dependencies)) {
        return false;
      }
      dependencies.setObjectPage(
        loadAllProgressObjectPage({
          rows: progress.rows,
          continuationToken: progress.continuationToken,
          isTruncated: progress.isTruncated,
          statusMessage: progress.status ?? "",
        }),
      );
    }
    return true;
  } catch (error) {
    return handleLoadAllError(error, source, progress, cancelState, dependencies);
  } finally {
    dependencies.loadAllRequests.finishLoadAllRequest(cancelState);
  }
}
