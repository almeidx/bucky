import { useRef, type ReactElement, type ReactNode } from "react";
import { cn } from "#lib/utils";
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
  const initialFocusSelector =
    dialog.kind === "rename"
      ? "#single-object-rename-name"
      : dialog.kind === "manual-bucket"
        ? "#manual-bucket-name"
        : undefined;

  return (
    <Dialog
      key={dialog.kind}
      open
      onOpenChange={(open, eventDetails) => {
        if (!open && contentRef.current?.querySelector('[aria-busy="true"]')) {
          eventDetails.cancel();
          return;
        }
        if (!open) {
          setDialog({ kind: "none" });
        }
      }}
    >
      <DialogContent
        ref={contentRef}
        className={cn(
          "max-h-[82vh] overflow-hidden",
          dialog.kind === "connection" && "sm:max-w-2xl",
        )}
        initialFocus={
          initialFocusSelector
            ? () =>
                contentRef.current?.querySelector<HTMLInputElement>(initialFocusSelector) ?? null
            : undefined
        }
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}
