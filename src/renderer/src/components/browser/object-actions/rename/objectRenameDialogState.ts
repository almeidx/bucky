import type { ObjectRow, RemoteCopyMode } from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { RenameDialogState } from "../../../../state/dialogStore.js";
import { singleObjectRenameDefaultName } from "../../../dialogs/singleObjectRenameState.js";

export type RenameDialogOpenMode = "move-dialog" | "single-object";

export interface ObjectRenameDialogStateOptions {
  mode?: RenameDialogOpenMode;
  operation?: RemoteCopyMode;
  rows: ObjectRow[];
  source?: DialogSource;
}

let nextRenameDialogAttemptId = 0;

export function buildObjectRenameDialogState({
  mode = "move-dialog",
  operation = "move",
  rows,
  source,
}: ObjectRenameDialogStateOptions): RenameDialogState | undefined {
  if (!source || rows.length === 0) {
    return undefined;
  }
  const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
  const singleObject =
    mode === "single-object" && operation === "move" && rows.length === 1
      ? rows.find((row) => row.type === "object")
      : undefined;
  const typedTarget =
    prefixes.length === 0 ? undefined : prefixes.length === 1 ? "prefix" : "bucket";

  return {
    kind: "rename",
    attemptId: ++nextRenameDialogAttemptId,
    rows,
    source,
    operation,
    destinationBucket: source.bucket,
    destinationPrefix: source.prefix,
    remoteConflictPolicy: "cancel",
    singleObjectName: singleObject ? singleObjectRenameDefaultName(singleObject) : undefined,
    typed: "",
    typedTarget,
    typedValue: objectRenameDialogTypedValue(typedTarget, prefixes, source),
  };
}

function objectRenameDialogTypedValue(
  typedTarget: RenameDialogState["typedTarget"],
  prefixes: readonly string[],
  source: DialogSource,
): string | undefined {
  if (typedTarget === "prefix") {
    return prefixes[0];
  }
  return typedTarget === "bucket" ? source.bucket : undefined;
}
