import type { ReactElement, ReactNode } from "react";
import { Dialog, DialogContent } from "../ui/dialog.js";
import type { StandardDialogState } from "./DialogRenderer.types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";

interface DialogFrameProps {
  children: ReactNode;
  dialog: StandardDialogState;
  setDialog(value: DialogStateUpdater): void;
}

export function DialogFrame({ children, dialog, setDialog }: DialogFrameProps): ReactElement {
  return (
    <Dialog
      key={dialog.kind}
      open
      onOpenChange={(open) => {
        if (!open) {
          setDialog({ kind: "none" });
        }
      }}
    >
      <DialogContent className="max-h-[82vh] overflow-hidden">{children}</DialogContent>
    </Dialog>
  );
}
