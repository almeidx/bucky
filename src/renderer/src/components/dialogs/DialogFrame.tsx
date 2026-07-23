import { useRef, type ReactElement, type ReactNode } from "react";
import { Dialog, DialogContent } from "../ui/dialog.js";
import type { StandardDialogState } from "./DialogRenderer.types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";

interface DialogFrameProps {
  children: ReactNode;
  dialog: StandardDialogState;
  setDialog(value: DialogStateUpdater): void;
}

export function DialogFrame({ children, dialog, setDialog }: DialogFrameProps): ReactElement {
  const contentRef = useRef<HTMLDivElement>(null);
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
      <DialogContent
        ref={contentRef}
        className="max-h-[82vh] overflow-y-auto"
        initialFocus={() =>
          contentRef.current?.querySelector<HTMLElement>("[data-slot='dialog-close']")
        }
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
