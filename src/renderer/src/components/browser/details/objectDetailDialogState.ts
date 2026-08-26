import { DEFAULT_PRESIGN_SECONDS } from "../../../../../shared/constants.js";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { DialogState } from "../../../state/dialogStore.js";
import { formatKeyValueLines } from "../../dialogs/keyValueDialogState.js";
import { metadataValuesFromDetails } from "../../dialogs/metadataRewriteValues.js";

export type ObjectDetailDialogKind = "metadata" | "presign" | "tags";
export type ObjectDetailDialogState = Extract<DialogState, { kind: ObjectDetailDialogKind }>;

export function objectDetailDialogIncludesTags(kind: ObjectDetailDialogKind): boolean {
  return kind === "tags";
}

export function objectDetailDialogStaleStatus(kind: ObjectDetailDialogKind): string {
  switch (kind) {
    case "metadata":
      return "Metadata rewrite selection changed. Select the object again to rewrite metadata.";
    case "presign":
      return "Presign selection changed. Select the object again to create a presigned URL.";
    case "tags":
      return "Tag edit selection changed. Select the object again to edit tags.";
  }
}

export function buildObjectDetailDialogState(
  kind: ObjectDetailDialogKind,
  source: DialogSource,
  details: HeadObjectDetails,
): ObjectDetailDialogState {
  switch (kind) {
    case "metadata":
      return {
        kind: "metadata",
        source,
        key: details.key,
        contentType: details.contentType ?? "",
        contentDisposition: details.contentDisposition ?? "",
        contentEncoding: details.contentEncoding ?? "",
        cacheControl: details.cacheControl ?? "",
        userMetadata: formatKeyValueLines(details.metadata),
        storageClass: details.storageClass,
        original: metadataValuesFromDetails(details),
      };
    case "presign":
      return {
        kind: "presign",
        source,
        key: details.key,
        expires: DEFAULT_PRESIGN_SECONDS,
        filename: "",
      };
    case "tags":
      return {
        kind: "tags",
        source,
        key: details.key,
        tags: formatKeyValueLines(details.tags ?? {}),
        original: details.tags ?? {},
      };
  }
}
