import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { BuckyApi } from "../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import type { ObjectRow } from "../../../../../shared/types.js";

export type ListPrefixRequest = Parameters<BuckyApi["listPrefix"]>[0];
export type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;

export const loadAllRowsDialogName = "Load All Rows";
export const loadAllBucketName = "example-backups";

export function loadAllObjectRow(key: string, size = 1, prefix = ""): ObjectRow {
  return makeObjectRow({ key, prefix, type: "object", size });
}

export function loadAllResult({
  bucket = loadAllBucketName,
  continuationToken,
  isTruncated = false,
  loadedCount,
  prefix = "",
  rows,
  statusMessage = "End of prefix.",
}: {
  bucket?: string;
  continuationToken?: string;
  isTruncated?: boolean;
  loadedCount?: number;
  prefix?: string;
  rows: ObjectRow[];
  statusMessage?: string;
}): ListPrefixResult {
  return {
    bucket,
    prefix,
    rows,
    ...(continuationToken ? { continuationToken } : {}),
    isTruncated,
    loadedCount: loadedCount ?? rows.length,
    statusMessage,
  };
}

export async function openLoadAllRowsDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByRole("button", { name: "Load all rows" }));
  return screen.findByRole("dialog", { name: loadAllRowsDialogName });
}

export async function confirmLoadAllRows(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByRole("button", { name: "Load all rows" }));
}
