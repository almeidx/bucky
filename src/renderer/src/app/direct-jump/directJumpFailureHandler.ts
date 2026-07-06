import type { BrowseTabState } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { directJumpFailurePlan, failedDirectJumpObjectPage } from "./directJumpState.js";
import { isFreshDirectJump } from "./directJumpFreshnessGuards.js";
import type { DirectJumpRetryOptions, DirectJumpRunnerDependencies } from "./directJumpTypes.js";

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
