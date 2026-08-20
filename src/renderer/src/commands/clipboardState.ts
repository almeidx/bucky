import type { ObjectRow } from "../../../shared/types.js";
import { userActionErrorMessage } from "../app/state/appErrorState.js";
import type { CopyContextSource } from "../state/dialogSources.js";
import type { ObjectPageState } from "../state/objectPageStore.js";

const STALE_COPY_STATUS = "Copy context changed. Repeat the copy action to continue.";

export type CopySelectionKind = "key" | "uri";

export function copySelectionLabel(kind: CopySelectionKind): string {
  return kind === "uri" ? "Copy selected S3 URIs" : "Copy selected keys";
}

export function copySelectionText(
  kind: CopySelectionKind,
  rows: ObjectRow[],
  source: CopyContextSource | undefined,
): string {
  const bucket = sourceBucket(source);
  if (kind === "uri" && bucket) {
    return rows.map((row) => `s3://${bucket}/${row.key}`).join("\n");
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
