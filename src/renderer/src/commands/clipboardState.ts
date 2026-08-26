import type { ObjectRow } from "../../../shared/types.js";
import { userActionErrorMessage } from "../app/state/appErrorState.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState } from "../state/objectPageStore.js";

const STALE_COPY_STATUS = "Copy context changed. Repeat the copy action to continue.";

export type CopySelectionKind = "key" | "uri";

export function copySelectionLabel(kind: CopySelectionKind, count: number): string {
  if (kind === "uri") {
    return count === 1 ? "Copy 1 selected S3 URI" : `Copy ${count} selected S3 URIs`;
  }
  return count === 1 ? "Copy 1 selected key" : `Copy ${count} selected keys`;
}

export function copySelectionText(
  kind: CopySelectionKind,
  rows: ObjectRow[],
  source: CopyContextSource | undefined,
): string | undefined {
  const bucket = sourceBucket(source);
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
