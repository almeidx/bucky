import { type NormalizedError } from "../../shared/types.js";
import { type ErrorClassificationContext } from "./errorClassificationTypes.js";

export function classifyProviderServiceError(
  context: ErrorClassificationContext,
): NormalizedError | undefined {
  const { common, httpStatus, lower, operation } = context;
  if (
    lower.includes("slowdown") ||
    lower.includes("throttl") ||
    lower.includes("toomanyrequests") ||
    lower.includes("too many requests") ||
    lower.includes("rate exceeded") ||
    lower.includes("rate limit") ||
    lower.includes("limitexceeded") ||
    httpStatus === 429 ||
    httpStatus === 503
  ) {
    return {
      category: "throttling",
      title: "Provider throttled the request",
      message: "The provider is slowing requests down.",
      hint: "Bucky will back off through the SDK retry policy; retry later if the operation fails.",
      ...common,
    };
  }
  if (lower.includes("accessdenied") || lower.includes("access denied") || httpStatus === 403) {
    return {
      category: "access-denied",
      title: "Permission denied",
      message: `The provider denied ${operation}.`,
      hint: accessDeniedHint(operation),
      ...common,
    };
  }
  if (lower.includes("nosuchbucket") || lower.includes("nosuchkey") || httpStatus === 404) {
    return {
      category: "not-found",
      title: "Not found",
      message: "The bucket or key was not found.",
      hint: "Check the bucket name, raw key, and object-vs-prefix ambiguity.",
      ...common,
    };
  }
  return undefined;
}

export function accessDeniedHint(operation: string): string {
  const lower = operation.toLowerCase();
  if (lower.includes("list buckets")) {
    return "Check that the credentials allow bucket discovery, such as s3:ListAllMyBuckets, or pin buckets manually.";
  }
  if (
    lower.includes("list bucket") ||
    lower.includes("list prefix") ||
    lower.includes("list-prefix")
  ) {
    return "Check that the credentials allow s3:ListBucket for this bucket and prefix.";
  }
  if (lower.includes("head bucket") || lower.includes("test connection")) {
    return "Check endpoint reachability and bucket permissions such as s3:ListBucket or s3:HeadBucket where supported.";
  }
  if (
    lower.includes("download") ||
    lower.includes("preview") ||
    lower.includes("head object") ||
    lower.includes("head destination")
  ) {
    return "Check that the credentials allow s3:GetObject for the object key.";
  }
  if (lower.includes("delete")) {
    return "Check that the credentials allow s3:DeleteObject for the selected key or prefix.";
  }
  if (lower.includes("upload")) {
    return "Check that the credentials allow s3:PutObject for the destination key.";
  }
  if (lower.includes("tag")) {
    return "Check that the credentials allow s3:GetObjectTagging and s3:PutObjectTagging for this object.";
  }
  if (lower.includes("metadata") || lower.includes("rewrite")) {
    return "Check that the credentials allow CopyObject-style rewrite permissions, including s3:GetObject on the source and s3:PutObject on the destination.";
  }
  if (lower.includes("rename") || lower.includes("move") || lower.includes("copy")) {
    return "Check that the credentials allow CopyObject-style move permissions, including s3:GetObject on the source, s3:PutObject on the destination, and s3:DeleteObject for source cleanup.";
  }
  return "Check the bucket policy and the specific S3 action required for this operation.";
}
