import { type ReactElement } from "react";
import { type DialogStateUpdater } from "../../state/dialogStore.js";
import { type ActiveDialogState, type DialogRendererProps } from "./DialogRenderer.types.js";
import { PresignDialog } from "./PresignDialog.js";
import { RowCeilingDialog } from "./RowCeilingDialog.js";
import { UploadDialog } from "./UploadDialog.js";
export { DownloadDialogAdapter } from "./DownloadDialogAdapter.js";

type PresignDialogState = Extract<ActiveDialogState, { kind: "presign" }>;

interface PresignDialogAdapterProps {
  dialog: PresignDialogState;
  setDialog(value: DialogStateUpdater): void;
  confirmPresign: DialogRendererProps["confirmPresign"];
  copyPresignedUrl: DialogRendererProps["copyPresignedUrl"];
}

export function PresignDialogAdapter({
  dialog,
  setDialog,
  confirmPresign,
  copyPresignedUrl,
}: PresignDialogAdapterProps): ReactElement {
  return (
    <PresignDialog
      expires={dialog.expires}
      error={dialog.error}
      filename={dialog.filename}
      result={dialog.result}
      confirmPresign={confirmPresign}
      copyPresignedUrl={copyPresignedUrl}
      onExpiresChange={(expires) => setDialog({ ...dialog, error: undefined, expires })}
      onFilenameChange={(filename) => setDialog({ ...dialog, error: undefined, filename })}
    />
  );
}

type RowCeilingDialogState = Extract<ActiveDialogState, { kind: "row-ceiling" }>;

interface RowCeilingDialogAdapterProps {
  dialog: RowCeilingDialogState;
  setDialog(value: DialogStateUpdater): void;
  confirmRowSoftCeiling: DialogRendererProps["confirmRowSoftCeiling"];
}

export function RowCeilingDialogAdapter({
  dialog,
  setDialog,
  confirmRowSoftCeiling,
}: RowCeilingDialogAdapterProps): ReactElement {
  return (
    <RowCeilingDialog
      dialog={dialog}
      confirmRowCeiling={confirmRowSoftCeiling}
      onNextCeilingChange={(nextCeiling) =>
        setDialog((current) =>
          current.kind === "row-ceiling" &&
          current.ceiling === dialog.ceiling &&
          current.loadedCount === dialog.loadedCount
            ? { ...current, nextCeiling }
            : current,
        )
      }
      onStop={() => setDialog({ kind: "none" })}
    />
  );
}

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
