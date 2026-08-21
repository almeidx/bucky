export function parentPrefixFor(prefix: string): string {
  const withoutTrailingSlash = prefix.endsWith("/") ? prefix.slice(0, -1) : prefix;
  const lastSeparator = withoutTrailingSlash.lastIndexOf("/");
  return lastSeparator >= 0 ? withoutTrailingSlash.slice(0, lastSeparator + 1) : "";
}

export function maskAccessKey(accessKeyId: string): string {
  if (accessKeyId.length <= 8) {
    return "*".repeat(accessKeyId.length);
  }
  return `${accessKeyId.slice(0, 4)}...${accessKeyId.slice(-4)}`;
}

export function startsWithS3UriScheme(value: string): boolean {
  return value.slice(0, "s3://".length).toLowerCase() === "s3://";
}
