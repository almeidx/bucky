export function isBucketVersioningVisible(status?: string): boolean {
  const normalized = status?.trim().toLowerCase();
  return normalized === "enabled" || normalized === "suspended";
}

export interface DownloadIntegrityMetadata {
  checksumType?: string;
  checksum?: Record<string, string | undefined>;
}

const FULL_OBJECT_CHECKSUM_PATTERNS = {
  // Require canonical base64, including zero padding bits, before comparing text.
  sha256: /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/u,
  sha1: /^[A-Za-z0-9+/]{26}[AEIMQUYcgkosw048]=$/u,
  crc32c: /^[A-Za-z0-9+/]{5}[AQgw]==$/u,
  crc32: /^[A-Za-z0-9+/]{5}[AQgw]==$/u,
};

export type DownloadChecksumAlgorithm = keyof typeof FULL_OBJECT_CHECKSUM_PATTERNS;

export function integrityDecision(
  headers: DownloadIntegrityMetadata,
):
  | { type: "checksum"; checksums: { algorithm: DownloadChecksumAlgorithm; expected: string }[] }
  | { type: "length-only" } {
  const checksums: { algorithm: DownloadChecksumAlgorithm; expected: string }[] = [];
  // Composite checksums require the original part boundaries. Missing/unknown types
  // and malformed values do not establish a digest of the completed file either.
  // https://docs.aws.amazon.com/AmazonS3/latest/userguide/checking-object-integrity-upload.html
  if (headers.checksumType === "FULL_OBJECT") {
    for (const algorithm of Object.keys(
      FULL_OBJECT_CHECKSUM_PATTERNS,
    ) as DownloadChecksumAlgorithm[]) {
      const expected = headers.checksum?.[algorithm];
      if (expected && FULL_OBJECT_CHECKSUM_PATTERNS[algorithm].test(expected)) {
        checksums.push({ algorithm, expected });
      }
    }
  }
  if (checksums.length > 0) {
    return { type: "checksum", checksums };
  }
  // ETags remain opaque object identities: their hex shape does not prove MD5
  // provenance (for example, SSE-KMS/SSE-C and directory bucket objects).
  return { type: "length-only" };
}
