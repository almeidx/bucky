import { formatCount } from "../../../../shared/model.js";
import { type DialogSource } from "../../state/dialogSources.js";
import { type ObjectPageState } from "../../state/objectPageStore.js";
import { type LoadAllCancelState } from "../request-guards/requestGuards.js";
import { normalizedProviderError } from "../state/appErrorState.js";
import {
  type LoadAllFailureSnapshot,
  type LoadAllProgressSnapshot,
} from "./loadAllPageSnapshots.js";
import {
  stopForCanceledLoadAllRequest,
  stopForRowSoftCeiling,
  stopForStaleLoadAllSource,
  stopForSupersededLoadAllRequest,
} from "./loadAllRunnerGuards.js";
import {
  type LoadAllProgress,
  loadAllProgressFromPage,
  mergeLoadAllProgress,
} from "./loadAllRunnerProgress.js";
import { loadingLoadAllObjectPage } from "./loadAllStatusState.js";
import { type LoadAllRunnerDependencies } from "./loadAllTypes.js";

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

export function requestNextLoadAllPage(
  source: DialogSource,
  progress: LoadAllProgress,
  cancelState: LoadAllCancelState,
  { api, loadAllRequests }: LoadAllRunnerDependencies,
): ReturnType<LoadAllRunnerDependencies["api"]["listPrefix"]> {
  const requestId = loadAllRequests.nextLoadAllPageRequestId();
  loadAllRequests.setLoadAllPageRequest(cancelState, requestId, progress.rows.length);
  return api.listPrefix({
    connectionId: source.connectionId,
    bucket: source.bucket,
    prefix: source.prefix,
    continuationToken: progress.continuationToken,
    requestId,
  });
}

export function loadAllProgressObjectPage({
  continuationToken,
  isTruncated,
  rows,
  statusMessage,
}: LoadAllProgressSnapshot): ObjectPageState {
  return {
    rows,
    continuationToken,
    isTruncated,
    loading: Boolean(continuationToken),
    status: continuationToken
      ? `Loading all rows (${formatCount(rows.length)} loaded).`
      : statusMessage,
    fullyLoaded: !isTruncated,
  };
}

export function failedLoadAllObjectPage({
  continuationToken,
  isTruncated,
  rows,
  status,
}: LoadAllFailureSnapshot): ObjectPageState {
  return {
    rows,
    continuationToken,
    isTruncated,
    loading: false,
    status: status ?? "Load all failed.",
    fullyLoaded: !isTruncated,
  };
}
