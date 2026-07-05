export interface ParsedDirectJump {
  bucket: string;
  key: string;
}

export function parseJumpInput(currentBucket: string, value: string): ParsedDirectJump {
  if (startsWithS3UriScheme(value)) {
    const withoutScheme = value.slice("s3://".length);
    const slash = withoutScheme.indexOf("/");
    const bucket = normalizeS3UriBucketSegment(
      slash === -1 ? withoutScheme : withoutScheme.slice(0, slash),
    );
    return slash === -1 ? { bucket, key: "" } : { bucket, key: withoutScheme.slice(slash + 1) };
  }
  return {
    bucket: currentBucket,
    key: value.startsWith("/") ? value.slice(1) : value,
  };
}

export function parentPrefix(key: string): string {
  const slash = key.lastIndexOf("/");
  return slash === -1 ? "" : key.slice(0, slash + 1);
}

function startsWithS3UriScheme(value: string): boolean {
  return value.slice(0, "s3://".length).toLowerCase() === "s3://";
}

function normalizeS3UriBucketSegment(segment: string): string {
  const trimmed = segment.trim();
  const bucket = decodeURIComponentOrOriginal(trimmed).trim();
  if (!bucket) {
    throw new Error("S3 URI bucket must not be empty.");
  }
  if (bucket.includes("/")) {
    throw new Error("S3 URI bucket must not contain path separators.");
  }
  return bucket;
}

function decodeURIComponentOrOriginal(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
