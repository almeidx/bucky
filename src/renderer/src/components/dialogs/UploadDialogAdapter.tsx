import type { ReactElement } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ActiveDialogState, DialogRendererProps } from "./DialogRenderer.types.js";
import { UploadDialog } from "./UploadDialog.js";

type UploadDialogState = Extract<ActiveDialogState, { kind: "upload" }>;

interface UploadDialogAdapterProps {
  dialog: UploadDialogState;
  setDialog(value: DialogStateUpdater): void;
  confirmUpload: DialogRendererProps["confirmUpload"];
}

export function UploadDialogAdapter({
  dialog,
  setDialog,
  confirmUpload,
}: UploadDialogAdapterProps): ReactElement {
  return (
    <UploadDialog
      bucket={dialog.source.bucket}
      conflictPolicy={dialog.conflictPolicy}
      error={dialog.error}
      paths={dialog.entries.map((entry) => entry.path)}
      prefix={dialog.prefix}
      confirmUpload={confirmUpload}
      onConflictPolicyChange={(conflictPolicy) =>
        setDialog((current) =>
          current.kind === "upload" &&
          current.source.tabId === dialog.source.tabId &&
          current.source.connectionId === dialog.source.connectionId &&
          current.source.bucket === dialog.source.bucket &&
          current.source.prefix === dialog.source.prefix
            ? { ...current, conflictPolicy }
            : current,
        )
      }
    />
  );
}
