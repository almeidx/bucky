import type { ConnectionMetadata } from "../../../../shared/types.js";

export function shouldOfferRegionAdoption(
  connection: ConnectionMetadata | undefined,
  bucket: string,
  correctRegion: string,
): boolean {
  const reportedRegion = correctRegion.trim().toLowerCase();
  if (!connection || !bucket || !reportedRegion) {
    return false;
  }
  if (connection.provider === "cloudflare-r2" || connection.provider === "minio") {
    return false;
  }
  const effectiveRegion = (connection.bucketRegions[bucket] ?? connection.region)
    .trim()
    .toLowerCase();
  return effectiveRegion !== reportedRegion;
}
