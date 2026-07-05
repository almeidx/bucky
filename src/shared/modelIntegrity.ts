export function isMultipartEtag(etag?: string): boolean {
  if (!etag) {
    return false;
  }
  return /-[1-9]\d*"?$/u.test(etag);
}

export function isSinglePartMd5Etag(etag?: string): boolean {
  if (!etag || isMultipartEtag(etag)) {
    return false;
  }
  return /^"?[a-f0-9]{32}"?$/iu.test(etag);
}

export function isBucketVersioningVisible(status?: string): boolean {
  const normalized = status?.trim().toLowerCase();
  return normalized === "enabled" || normalized === "suspended";
}

export function integrityDecision(headers: {
  etag?: string;
  checksum?: Record<string, string | undefined>;
}): "checksum" | "single-part-md5" | "length-only" {
  if (headers.checksum && Object.values(headers.checksum).some(Boolean)) {
    return "checksum";
  }
  if (isSinglePartMd5Etag(headers.etag)) {
    return "single-part-md5";
  }
  return "length-only";
}
