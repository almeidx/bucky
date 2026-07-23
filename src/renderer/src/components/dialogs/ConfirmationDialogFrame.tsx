import { useRef, type ReactElement, type ReactNode } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { AlertDialog, AlertDialogContent } from "../ui/alert-dialog.js";
import type { ConfirmationDialogState } from "./DialogRenderer.types.js";

interface ConfirmationDialogFrameProps {
  children: ReactNode;
  dialog: ConfirmationDialogState;
  setDialog(value: DialogStateUpdater): void;
}

export function ConfirmationDialogFrame({
  children,
  dialog,
  setDialog,
}: ConfirmationDialogFrameProps): ReactElement {
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <AlertDialog
      key={dialog.kind}
      open
      onOpenChange={(open) => {
        if (!open) {
          setDialog({ kind: "none" });
        }
      }}
    >
      <AlertDialogContent
        ref={contentRef}
        initialFocus={() =>
          contentRef.current?.querySelector<HTMLElement>("[data-slot='alert-dialog-cancel']")
        }
      >
        {children}
      </AlertDialogContent>
    </AlertDialog>
  );
}
