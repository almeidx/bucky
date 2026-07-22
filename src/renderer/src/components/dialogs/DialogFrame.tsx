import { useRef, type ReactElement, type ReactNode } from "react";
import { cn } from "../../lib/utils.js";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog.js";
import { dialogAccessibleName } from "./dialogAccessibleName.js";
import type { ActiveDialogState } from "./DialogRenderer.types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";

interface DialogFrameProps {
  children: ReactNode;
  dialog: ActiveDialogState;
  setDialog(value: DialogStateUpdater): void;
}

export function DialogFrame({ children, dialog, setDialog }: DialogFrameProps): ReactElement {
  const dialogLabel = dialogAccessibleName(dialog);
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
        className={cn(
          "max-h-[82vh] overflow-y-auto sm:max-w-[720px]",
          dialog.kind === "connection" && "connection-modal sm:max-w-[900px]",
        )}
        initialFocus={() =>
          contentRef.current?.querySelector<HTMLElement>("[data-slot='dialog-close']")
        }
      >
        <DialogTitle className="sr-only">{dialogLabel} dialog</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
