import type { ObjectRow } from "../../../shared/types.js";
import type { DialogSource } from "../state/dialogSources.js";
import type { FolderSizePrefixRequestState } from "../state/requestLifecycleStore.js";

export interface SelectionActionState {
  disabledReason?: string;
  label: string;
}

export interface FolderSizeSelectionActionState extends SelectionActionState {
  pending: boolean;
}

export interface SelectionActionAvailability {
  copyKeys: SelectionActionState;
  copyUris: SelectionActionState;
  folderSize?: FolderSizeSelectionActionState;
  prefixCount: number;
  selectedCount: number;
  singleObject?: ObjectRow;
  singlePrefix?: ObjectRow;
}

export function buildSelectionActionAvailability(input: {
  bucket?: string;
  prefixRequests?: readonly FolderSizePrefixRequestState[];
  rows: readonly ObjectRow[];
  source?: DialogSource;
}): SelectionActionAvailability {
  const { rows } = input;
  const selectedCount = rows.length;
  const prefixes = rows.filter((row) => row.type === "prefix");
  const singleRow = selectedCount === 1 ? rows[0] : undefined;
  const source = input.source;
  const pendingPrefixCount = source
    ? prefixes.filter((row) =>
        input.prefixRequests?.some(
          (request) =>
            request.rowId === row.id &&
            request.key === row.key &&
            sameDialogSource(request.source, source),
        ),
      ).length
    : 0;
  const folderSize =
    prefixes.length === 0
      ? undefined
      : {
          label: selectionLabel("Calculate Folder Size", "Calculate Folder Sizes", prefixes.length),
          pending: pendingPrefixCount > 0,
          ...(pendingPrefixCount > 0
            ? {
                disabledReason: "Already calculating.",
              }
            : {}),
        };

  return {
    copyKeys: {
      label: "Copy Keys",
    },
    copyUris: {
      label: "Copy S3 URIs",
      ...(!input.bucket ? { disabledReason: "Bucket required." } : {}),
    },
    folderSize,
    prefixCount: prefixes.length,
    selectedCount,
    singleObject: singleRow?.type !== "prefix" ? singleRow : undefined,
    singlePrefix: singleRow?.type === "prefix" ? singleRow : undefined,
  };
}

function selectionLabel(singular: string, plural: string, count: number): string {
  return count === 1 ? singular : plural;
}

export function sameDialogSource(first: DialogSource, second: DialogSource): boolean {
  return (
    first.tabId === second.tabId &&
    first.connectionId === second.connectionId &&
    first.bucket === second.bucket &&
    first.prefix === second.prefix
  );
}
