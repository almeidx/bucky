import type { ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { RenameDialogState } from "../../state/dialogStore.js";

export const renameObjectRow: ObjectRow = {
  id: "object:docs/report.txt",
  type: "object",
  key: "docs/report.txt",
  displayName: "report.txt",
  size: 1024,
  selected: true,
};

export const renameDialogSource = {
  tabId: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "source-bucket",
  prefix: "docs/",
};

export function renameDialog(overrides: Partial<RenameDialogState> = {}): RenameDialogState {
  return {
    kind: "rename",
    attemptId: 1,
    rows: [renameObjectRow],
    source: renameDialogSource,
    operation: "move",
    destinationBucket: renameDialogSource.bucket,
    destinationPrefix: renameDialogSource.prefix,
    remoteConflictPolicy: "cancel",
    singleObjectName: "renamed.txt",
    typed: "",
    ...overrides,
  };
}
