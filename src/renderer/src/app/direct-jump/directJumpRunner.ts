import {
  type AppState,
  type BrowseTabState,
  type ConnectionId,
  type DirectJumpResult,
} from "../../../../shared/types.js";
import { type DialogSource } from "../../state/dialogSources.js";
import { dialogSourceFromTab } from "../../utils/appHelpers.js";
import { isFreshDirectJump, isFreshReturnedDirectJumpState } from "./directJumpFreshnessGuards.js";
import { applyResolvedDirectJumpUi } from "./directJumpResolvedUi.js";
import { type DirectJumpResultPlan } from "./directJumpResultPlanState.js";
import {
  directJumpFailurePlan,
  directJumpResultPlan,
  failedDirectJumpObjectPage,
  failedDirectJumpTabUpdateObjectPage,
  resolvingDirectJumpObjectPage,
} from "./directJumpState.js";
import {
  type DirectJumpRetryOptions,
  type DirectJumpRunnerDependencies,
} from "./directJumpTypes.js";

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
  dependencies.setOpeningBucket(undefined);
  dependencies.setObjectPage(resolvingDirectJumpObjectPage);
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
    requestId,
    result,
    source,
    tab,
  });
  if (!resultPlan) {
    return;
  }
  await applyResolvedDirectJumpUi({ connectionId, dependencies, result, resultPlan });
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

export function handleRejectedDirectJump({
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
      retryPath: path,
      regionAdoptionAttempted: retryOptions.regionAdoptionAttempted,
    })
  ) {
    return;
  }
  dependencies.updateVisibleBucketStatus(failure.failedBucket, "error", failure.normalizedError);
  dependencies.setObjectPage(failedDirectJumpObjectPage(failure.status));
}

interface DirectJumpTabPersistenceOptions {
  dependencies: DirectJumpRunnerDependencies;
  requestId: number;
  result: DirectJumpResult;
  source: DialogSource;
  tab: BrowseTabState;
}

export async function persistDirectJumpTabState({
  dependencies,
  requestId,
  result,
  source,
  tab,
}: DirectJumpTabPersistenceOptions): Promise<DirectJumpResultPlan | undefined> {
  const resultPlan = directJumpResultPlan(tab, source, result);
  let state: AppState;
  try {
    state = await dependencies.api.updateTab(resultPlan.nextTab);
  } catch (error) {
    if (isFreshDirectJump(dependencies, requestId, source)) {
      dependencies.setObjectPage(failedDirectJumpTabUpdateObjectPage(error));
    }
    return undefined;
  }
  if (
    !isFreshReturnedDirectJumpState(dependencies, requestId, source, state, resultPlan.targetSource)
  ) {
    return undefined;
  }
  dependencies.applyTabState(state);
  return resultPlan;
}

interface DirectJumpVisibleBucketLoaderOptions {
  connectionId: ConnectionId;
  currentBucket: string;
  dependencies: DirectJumpRunnerDependencies;
  requestId: number;
  result: DirectJumpResult;
  source: DialogSource;
}

export async function loadVisibleBucketForDirectJumpResult({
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
