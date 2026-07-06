import type { DialogSource } from "../../state/dialogSources.js";
import { normalizedProviderError } from "../state/appErrorState.js";
import { failedLoadAllObjectPage } from "./loadAllProgressState.js";
import type { LoadAllRunnerDependencies } from "./loadAllTypes.js";
import {
  stopForCanceledLoadAllRequest,
  stopForStaleLoadAllSource,
  stopForSupersededLoadAllRequest,
} from "./loadAllRunnerGuards.js";
import type { LoadAllProgress } from "./loadAllRunnerProgress.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";

export function handleLoadAllError(
  error: unknown,
  source: DialogSource,
  progress: LoadAllProgress,
  cancelState: LoadAllCancelState,
  dependencies: LoadAllRunnerDependencies,
): false {
  if (stopForSupersededLoadAllRequest(cancelState, dependencies)) {
    return false;
  }
  if (stopForCanceledLoadAllRequest(progress, cancelState, dependencies)) {
    return false;
  }
  if (stopForStaleLoadAllSource(source, dependencies)) {
    return false;
  }
  const normalized = normalizedProviderError(error);
  dependencies.updateVisibleBucketStatus(source.bucket, "error", normalized);
  dependencies.setObjectPage(
    failedLoadAllObjectPage({
      rows: progress.rows,
      continuationToken: progress.continuationToken,
      isTruncated: progress.isTruncated,
      status:
        normalized?.message ??
        (error instanceof Error ? error.message : progress.status || undefined),
    }),
  );
  return false;
}
