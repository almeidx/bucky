import {
  StorageClass as S3StorageClassValues,
  type StorageClass as S3StorageClass,
} from "@aws-sdk/client-s3";

export function sdkStorageClass(value: string | undefined): S3StorageClass | undefined {
  if (!value) {
    return undefined;
  }
  const normalized = value
    .trim()
    .replace(/[\s-]+/gu, "_")
    .toUpperCase();
  return Object.values(S3StorageClassValues).find(
    (storageClass): storageClass is S3StorageClass => storageClass === normalized,
  );
}

export function encodeCopySource(bucket: string, key: string, versionId?: string): string {
  const source = `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  return versionId ? `${source}?versionId=${encodeURIComponent(versionId)}` : source;
}

export function encodeTagging(tags: readonly { Key: string; Value: string }[]): string | undefined {
  const params = new URLSearchParams();
  for (const tag of tags) {
    params.set(tag.Key, tag.Value);
  }
  const encoded = params.toString();
  return encoded || undefined;
}
