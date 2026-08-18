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
  const connectionDialog = dialog.kind === "connection";
  const manualNewConnection = isManualNewConnectionDialog(dialog);
  const returnFocusRef = useRef(captureActiveElement());
  const returnFocusMarkerRef = useRef(
    returnFocusRef.current?.dataset.connectionDialogOpener ?? null,
  );
  const initialFocusSelector = manualNewConnection
    ? "#connection-display-name"
    : dialog.kind === "create-object"
      ? "#create-object-name"
      : dialog.kind === "rename"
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
          isCompactFormDialog(dialog.kind) && "sm:max-w-lg",
        )}
        finalFocus={
          connectionDialog
            ? () =>
                resolveConnectionDialogFinalFocus(
                  returnFocusRef.current,
                  returnFocusMarkerRef.current,
                  Boolean(dialog.connection),
                )
            : undefined
        }
        initialFocus={
          initialFocusSelector
            ? () =>
                contentRef.current?.querySelector<HTMLInputElement>(initialFocusSelector) ?? null
            : undefined
        }
        showCloseButton={!isFormDialog(dialog.kind)}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

function captureActiveElement(): HTMLElement | null {
  const activeElement = document.activeElement;
  return activeElement instanceof HTMLElement && activeElement !== document.body
    ? activeElement
    : null;
}

function resolveConnectionDialogFinalFocus(
  initialTarget: HTMLElement | null,
  openerMarker: string | null,
  fallbackToSidebarTrigger: boolean,
): HTMLElement | null {
  if (initialTarget?.isConnected) {
    return initialTarget;
  }
  if (!openerMarker) {
    return fallbackToSidebarTrigger
      ? document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']")
      : null;
  }
  return (
    Array.from(document.querySelectorAll<HTMLElement>("[data-connection-dialog-opener]")).find(
      (element) => element.dataset.connectionDialogOpener === openerMarker,
    ) ??
    (fallbackToSidebarTrigger
      ? document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']")
      : null)
  );
}

function isManualNewConnectionDialog(dialog: StandardDialogState): boolean {
  return (
    dialog.kind === "connection" &&
    !dialog.connection &&
    dialog.importCandidates === undefined &&
    dialog.importError === undefined &&
    dialog.importHttpWarningCandidate === undefined &&
    dialog.importPlaintextCandidate === undefined &&
    dialog.importLoading !== true &&
    dialog.importingCandidateId === undefined
  );
}

function isFormDialog(kind: StandardDialogState["kind"]): boolean {
  return kind === "connection" || isCompactFormDialog(kind);
}

function isCompactFormDialog(kind: StandardDialogState["kind"]): boolean {
  return [
    "download",
    "create-object",
    "manual-bucket",
    "metadata",
    "presign",
    "rename",
    "row-ceiling",
    "tags",
    "upload",
  ].includes(kind);
}
