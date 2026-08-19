import type { BrowseTabState, DirectJumpResult } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../utils/appHelpers.js";
import { handleRejectedDirectJump } from "./directJumpFailureHandler.js";
import { isFreshDirectJump } from "./directJumpFreshnessGuards.js";
import { applyResolvedDirectJumpUi } from "./directJumpResolvedUi.js";
import { resolvingDirectJumpObjectPage } from "./directJumpState.js";
import { persistDirectJumpTabState } from "./directJumpTabPersistence.js";
import type { DirectJumpRetryOptions, DirectJumpRunnerDependencies } from "./directJumpTypes.js";
import { loadVisibleBucketForDirectJumpResult } from "./directJumpVisibleBucketLoader.js";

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
