import type { ReactElement } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ActiveDialogState, DialogRendererProps } from "./DialogRenderer.types.js";
import { PresignDialog } from "./PresignDialog.js";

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
