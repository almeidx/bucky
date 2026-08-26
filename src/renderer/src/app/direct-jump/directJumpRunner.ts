import type {
  AppState,
  BrowseTabState,
  ConnectionId,
  DirectJumpResult,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import { isFreshDirectJump, isFreshReturnedDirectJumpState } from "./directJumpFreshnessGuards.js";
import { applyResolvedDirectJumpUi } from "./directJumpResolvedUi.js";
import type { DirectJumpResultPlan } from "./directJumpResultPlanState.js";
import {
  directJumpFailurePlan,
  directJumpResultPlan,
  failedDirectJumpObjectPage,
  failedDirectJumpTabUpdateObjectPage,
  resolvingDirectJumpObjectPage,
} from "./directJumpState.js";
import type { DirectJumpRetryOptions, DirectJumpRunnerDependencies } from "./directJumpTypes.js";

export async function runDirectJumpFromTab(
  tab: BrowseTabState,
  path: string,
  options: DirectJumpRetryOptions,
  dependencies: DirectJumpRunnerDependencies,
): Promise<void> {
  const connectionId = tab.connectionId;
  const currentBucket = tab.bucket;
  if (!connectionId || !currentBucket) {
    return;
  }
  const source = dialogSourceFromTab(tab);
  if (!source) {
    return;
  }
  const requestId = dependencies.directJumpRequests.beginDirectJumpRequest();
  const fieldLocal = options.feedbackTarget === "field";
  dependencies.setOpeningBucket(undefined);
  dependencies.setObjectPage((current) =>
    resolvingDirectJumpObjectPage(current, options.feedbackTarget, path),
  );
  let result: DirectJumpResult;
  try {
    result = await dependencies.api.directJump(connectionId, currentBucket, path);
  } catch (error) {
    handleRejectedDirectJump({
      currentBucket,
      dependencies,
      error,
      path,
      requestId,
      retryOptions: options,
      source,
      tab,
    });
    return;
  }
  if (!isFreshDirectJump(dependencies, requestId, source)) {
    return;
  }
  if (
    !(await loadVisibleBucketForDirectJumpResult({
      connectionId,
      currentBucket,
      dependencies,
      requestId,
      result,
      source,
    }))
  ) {
    return;
  }
  const resultPlan = await persistDirectJumpTabState({
    dependencies,
    fieldLocal,
    requestId,
    result,
    source,
    tab,
  });
  if (resultPlan.kind === "failed") {
    return;
  }
  if (resultPlan.kind === "stale") {
    return;
  }
  await applyResolvedDirectJumpUi({
    connectionId,
    dependencies,
    result,
    resultPlan: resultPlan.resultPlan,
  });
}

interface DirectJumpFailureHandlerOptions {
  currentBucket: string;
  dependencies: DirectJumpRunnerDependencies;
  error: unknown;
  path: string;
  requestId: number;
  retryOptions: DirectJumpRetryOptions;
  source: DialogSource;
  tab: BrowseTabState;
}

function handleRejectedDirectJump({
  currentBucket,
  dependencies,
  error,
  path,
  requestId,
  retryOptions,
  source,
  tab,
}: DirectJumpFailureHandlerOptions): void {
  if (!isFreshDirectJump(dependencies, requestId, source)) {
    return;
  }
  const failure = directJumpFailurePlan(currentBucket, path, error);
  if (
    dependencies.promptForRegionAdoption(error, tab, {
      bucket: failure.regionAdoptionBucket,
      feedbackTarget: retryOptions.feedbackTarget,
      retryPath: path,
      regionAdoptionAttempted: retryOptions.regionAdoptionAttempted,
    })
  ) {
    return;
  }
  dependencies.updateVisibleBucketStatus(failure.failedBucket, "error", failure.normalizedError);
  const fieldLocal = retryOptions.feedbackTarget === "field";
  dependencies.setObjectPage(failedDirectJumpObjectPage(failure.status, fieldLocal));
}

interface DirectJumpTabPersistenceOptions {
  dependencies: DirectJumpRunnerDependencies;
  fieldLocal: boolean;
  requestId: number;
  result: DirectJumpResult;
  source: DialogSource;
  tab: BrowseTabState;
}

type DirectJumpTabPersistenceResult =
  | { kind: "failed" }
  | { kind: "resolved"; resultPlan: DirectJumpResultPlan }
  | { kind: "stale" };

async function persistDirectJumpTabState({
  dependencies,
  fieldLocal,
  requestId,
  result,
  source,
  tab,
}: DirectJumpTabPersistenceOptions): Promise<DirectJumpTabPersistenceResult> {
  const resultPlan = directJumpResultPlan(tab, source, result);
  let state: AppState;
  try {
    state = await dependencies.api.updateTab(resultPlan.nextTab);
  } catch (error) {
    if (isFreshDirectJump(dependencies, requestId, source)) {
      dependencies.setObjectPage(failedDirectJumpTabUpdateObjectPage(error, fieldLocal));
      return { kind: "failed" };
    }
    return { kind: "stale" };
  }
  if (
    !isFreshReturnedDirectJumpState(dependencies, requestId, source, state, resultPlan.targetSource)
  ) {
    return { kind: "stale" };
  }
  dependencies.applyTabState(state);
  return { kind: "resolved", resultPlan };
}

interface DirectJumpVisibleBucketLoaderOptions {
  connectionId: ConnectionId;
  currentBucket: string;
  dependencies: DirectJumpRunnerDependencies;
  requestId: number;
  result: DirectJumpResult;
  source: DialogSource;
}

async function loadVisibleBucketForDirectJumpResult({
  connectionId,
  currentBucket,
  dependencies,
  requestId,
  result,
  source,
}: DirectJumpVisibleBucketLoaderOptions): Promise<boolean> {
  if (result.bucket === currentBucket) {
    return true;
  }
  await dependencies.loadBucketsWithVisibleBucket(connectionId, result.bucket, "unverified", {
    source: { tabId: source.tabId, connectionId: source.connectionId },
  });
  return isFreshDirectJump(dependencies, requestId, source);
}
