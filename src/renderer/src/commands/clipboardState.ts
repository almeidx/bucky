import type { ConnectionMetadata, ObjectRow } from "../../../shared/types.js";
import { userActionErrorMessage } from "../app/state/appErrorState.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState } from "../state/objectPageStore.js";

const STALE_COPY_STATUS = "Copy context changed. Repeat the copy action to continue.";

export type CopySelectionKind = "key" | "uri" | "public-url";

export function copySelectionLabel(kind: CopySelectionKind, count: number): string {
  if (kind === "public-url") {
    return count === 1 ? "Copy public URL" : `Copy ${count} public URLs`;
  }
  if (kind === "uri") {
    return count === 1 ? "Copy 1 selected S3 URI" : `Copy ${count} selected S3 URIs`;
  }
  return count === 1 ? "Copy 1 selected key" : `Copy ${count} selected keys`;
}

export function copySelectionText(
  kind: CopySelectionKind,
  rows: ObjectRow[],
  source: CopyContextSource | undefined,
  connection?: ConnectionMetadata,
): string | undefined {
  const bucket = sourceBucket(source);
  if (kind === "public-url") {
    if (!bucket || !connection || rows.some((row) => row.type === "prefix")) return undefined;
    return rows.map((row) => publicObjectUrl(connection, bucket, row.key)).join("\n");
  }
  if (kind === "uri") {
    return bucket ? rows.map((row) => `s3://${bucket}/${row.key}`).join("\n") : undefined;
  }
  return rows.map((row) => row.key).join("\n");
}

export function staleCopyObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    status: STALE_COPY_STATUS,
  };
}

export function copyFailedObjectPage(
  current: ObjectPageState,
  label: string,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `${label} failed: ${userActionErrorMessage(error)}`,
  };
}

function sourceBucket(source: CopyContextSource | undefined): string | undefined {
  return source && "bucket" in source ? source.bucket : undefined;
}

export function publicObjectUrl(
  connection: Pick<ConnectionMetadata, "endpoint" | "region" | "addressing" | "bucketRegions">,
  bucket: string,
  key: string,
): string {
  const region = connection.bucketRegions[bucket] || connection.region || "us-east-1";
  const endpoint = new URL(connection.endpoint.trim() || "https://s3.amazonaws.com");
  if (endpoint.protocol !== "https:" && endpoint.protocol !== "http:") {
    throw new Error("Public URLs require an HTTP or HTTPS endpoint.");
  }
  if (endpoint.hostname === "s3.amazonaws.com" && endpoint.pathname === "/") {
    endpoint.hostname = `s3.${region}.${region.startsWith("cn-") ? "amazonaws.com.cn" : "amazonaws.com"}`;
  }
  endpoint.username = "";
  endpoint.password = "";
  endpoint.search = "";
  endpoint.hash = "";
  const encode = (part: string): string =>
    encodeURIComponent(part).replace(
      /[!'()*]/g,
      (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
    );
  const path = endpoint.pathname.replace(/\/$/, "");
  if (connection.addressing === "virtual") {
    endpoint.hostname = `${bucket}.${endpoint.hostname}`;
  }
  const bucketPath = connection.addressing === "path" ? `/${encode(bucket)}` : "";
  return `${endpoint.origin}${path}${bucketPath}/${key.split("/").map(encode).join("/")}`;
}
