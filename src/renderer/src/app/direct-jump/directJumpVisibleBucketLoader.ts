import type { ConnectionId, DirectJumpResult } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { isFreshDirectJump } from "./directJumpFreshnessGuards.js";
import type { DirectJumpRunnerDependencies } from "./directJumpTypes.js";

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
