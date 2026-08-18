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
  const returnToConnectionEditorRef = useRef(false);

  return (
    <AlertDialog
      key={dialog.kind}
      open
      onOpenChange={(open, eventDetails) => {
        if (!open && contentRef.current?.querySelector('[aria-busy="true"]')) {
          eventDetails.cancel();
          return;
        }
        if (!open) {
          returnToConnectionEditorRef.current =
            dialog.kind === "confirm-remove-connection" && Boolean(dialog.returnDialog);
          setDialog(
            dialog.kind === "confirm-remove-connection" && dialog.returnDialog
              ? { ...dialog.returnDialog, focusRemoveOnOpen: true }
              : { kind: "none" },
          );
        }
      }}
    >
      <AlertDialogContent
        ref={contentRef}
        className={
          dialog.kind === "confirm-remove-connection"
            ? "max-h-[calc(100vh-2rem)] overflow-y-auto"
            : undefined
        }
        finalFocus={
          dialog.kind === "confirm-remove-connection"
            ? () => (returnToConnectionEditorRef.current ? false : resolveConnectionRemovalFocus())
            : undefined
        }
        initialFocus={() =>
          contentRef.current?.querySelector<HTMLElement>("[data-slot='alert-dialog-cancel']")
        }
      >
        {children}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function resolveConnectionRemovalFocus(): HTMLElement | false {
  return (
    document.querySelector<HTMLElement>("[data-connection-remove-action]") ??
    document.querySelector<HTMLElement>("[data-slot='first-run-workspace'] button") ??
    document.querySelector<HTMLElement>(
      "[aria-current='page'][aria-label^='Select connection ']",
    ) ??
    document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']") ??
    false
  );
}
