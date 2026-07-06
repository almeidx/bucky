import type { BuckyApi } from "../../../../../preload/api.js";
import type { BucketSummary, NormalizedError } from "../../../../../shared/types.js";

export type HeadObject = Pick<BuckyApi, "headObject">["headObject"];

export type UpdateVisibleBucketStatus = (
  bucketName: string,
  status: BucketSummary["status"],
  error?: NormalizedError,
) => void;
