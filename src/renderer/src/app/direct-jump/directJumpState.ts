import type { NormalizedError } from "../../../../shared/types.js";
import { directJumpBucketForPath } from "../../components/dialogs/dialogHelpers.js";
import { normalizedProviderError } from "../state/appErrorState.js";
export * from "./directJumpObjectPageState.js";
export * from "./directJumpResultPlanState.js";

export interface DirectJumpFailurePlan {
  failedBucket: string;
  normalizedError?: NormalizedError;
  regionAdoptionBucket: string;
  status: string;
}

export function directJumpFailurePlan(
  currentBucket: string,
  path: string,
  error: unknown,
): DirectJumpFailurePlan {
  const normalizedError = normalizedProviderError(error);
  const regionAdoptionBucket = directJumpBucketForPath(currentBucket, path);
  return {
    failedBucket: regionAdoptionBucket || currentBucket,
    normalizedError,
    regionAdoptionBucket,
    status:
      normalizedError?.message ?? (error instanceof Error ? error.message : "Path jump failed."),
  };
}
