import { captureActiveElement, takeObjectOperationReturnFocus } from "./dialogReturnFocus.js";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { cn } from "#lib/utils";
import { Dialog, DialogContent } from "../ui/dialog.js";
import type { StandardDialogState } from "./DialogRenderer.types.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { takeCommandPaletteReturnFocus } from "../command/commandPaletteFocusTarget.js";

interface DialogFrameProps {
  children: ReactNode;
  dialog: StandardDialogState;
  setDialog(value: DialogStateUpdater): void;
}

export function DialogFrame({ children, dialog, setDialog }: DialogFrameProps): ReactElement {
  const contentRef = useRef<HTMLDivElement>(null);
  const newConnection = isNewConnectionDialog(dialog);
  const importMode = dialog.kind === "connection" && dialog.importMode === true;
  const [returnFocusTarget] = useState(captureActiveElement);
  const [returnFocusMarker] = useState(
    () => returnFocusTarget?.dataset.connectionDialogOpener ?? null,
  );
  const [commandPaletteReturnFocusTarget] = useState(() =>
    (dialog.kind === "manual-bucket" && dialog.origin === "command-palette") ||
    dialog.kind === "rename"
      ? takeCommandPaletteReturnFocus()
      : null,
  );
  const [objectOperationReturnFocusTarget] = useState(() =>
    dialog.kind === "rename" ? takeObjectOperationReturnFocus() : null,
  );
  const importedDisplayName =
    dialog.kind === "connection" && dialog.importMode && dialog.importingCandidateId
      ? dialog.importCandidates?.find((candidate) => candidate.id === dialog.importingCandidateId)
          ?.displayName
      : undefined;
  const initialFocusSelector = importMode
    ? connectionImportInitialFocusSelector(dialog)
    : newConnection
      ? "#connection-display-name"
      : dialog.kind === "download"
        ? "#download-destination"
        : dialog.kind === "create-object"
          ? "#create-object-name"
          : dialog.kind === "rename"
            ? dialog.singleObjectName === undefined
              ? "#batch-rename-destination-prefix:not(:disabled)"
              : "#single-object-rename-name"
            : dialog.kind === "manual-bucket"
              ? "#manual-bucket-name"
              : dialog.kind === "upload"
                ? "#upload-remote-conflict-policy:not(:disabled), [data-slot='dialog-close']:not(:disabled)"
                : undefined;

  return (
    <Dialog
      key={dialog.kind === "rename" ? dialog.attemptId : dialog.kind}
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
          dialog.kind === "connection" && (importMode ? "sm:max-w-xl" : "sm:max-w-2xl"),
          isCompactFormDialog(dialog.kind) && "sm:max-w-lg",
        )}
        finalFocus={
          dialog.kind === "rename"
            ? () =>
                resolveRenameDialogFinalFocus(
                  returnFocusTarget,
                  commandPaletteReturnFocusTarget,
                  objectOperationReturnFocusTarget,
                )
            : dialog.kind === "manual-bucket"
              ? () =>
                  resolveManualBucketDialogFinalFocus(
                    dialog.origin,
                    returnFocusTarget,
                    commandPaletteReturnFocusTarget,
                  )
              : returnFocusMarker || importedDisplayName
                ? () =>
                    resolveConnectionDialogFinalFocus(
                      returnFocusTarget,
                      returnFocusMarker,
                      importedDisplayName,
                    )
                : undefined
        }
        initialFocus={
          initialFocusSelector
            ? () => contentRef.current?.querySelector<HTMLElement>(initialFocusSelector) ?? null
            : undefined
        }
        showCloseButton={!isFormDialog(dialog.kind)}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

function resolveRenameDialogFinalFocus(
  initialTarget: HTMLElement | null,
  commandPaletteTarget: HTMLElement | null,
  objectOperationTarget: HTMLElement | null,
): HTMLElement | null {
  if (commandPaletteTarget?.isConnected) {
    return commandPaletteTarget;
  }
  if (objectOperationTarget?.isConnected) {
    return objectOperationTarget;
  }
  if (initialTarget?.isConnected) {
    return initialTarget;
  }
  return (
    document.querySelector<HTMLElement>("[data-slot='object-table-scroll']") ??
    document.querySelector<HTMLElement>("[aria-label='Path or S3 URI']")
  );
}

function resolveManualBucketDialogFinalFocus(
  origin: Extract<StandardDialogState, { kind: "manual-bucket" }>["origin"],
  initialTarget: HTMLElement | null,
  commandPaletteTarget: HTMLElement | null,
): HTMLElement | null {
  if (origin === "command-palette") {
    if (commandPaletteTarget?.isConnected) {
      return commandPaletteTarget;
    }
    if (initialTarget?.isConnected) {
      return initialTarget;
    }
  }
  const bucketActions = document.querySelector<HTMLElement>("[data-manual-bucket-dialog-opener]");
  if (bucketActions) {
    return bucketActions;
  }
  return document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']");
}

function resolveConnectionDialogFinalFocus(
  initialTarget: HTMLElement | null,
  openerMarker: string | null,
  importedDisplayName: string | undefined,
): HTMLElement | null {
  if (importedDisplayName) {
    const importedTarget = Array.from(
      document.querySelectorAll<HTMLElement>("[data-connection-display-name]"),
    ).find((element) => element.dataset.connectionDisplayName === importedDisplayName);
    if (importedTarget) {
      return importedTarget;
    }
    const sidebarTrigger = document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']");
    if (sidebarTrigger) {
      return sidebarTrigger;
    }
  }
  if (initialTarget?.isConnected) {
    return initialTarget;
  }
  if (!openerMarker) {
    return null;
  }
  return (
    Array.from(document.querySelectorAll<HTMLElement>("[data-connection-dialog-opener]")).find(
      (element) => element.dataset.connectionDialogOpener === openerMarker,
    ) ?? null
  );
}

function connectionImportInitialFocusSelector(dialog: StandardDialogState): string {
  if (dialog.kind !== "connection" || dialog.importLoading) {
    return "#connection-import-dialog";
  }
  return dialog.importCandidates?.some(
    (candidate) => candidate.hasSecret && candidate.unavailableReason === undefined,
  )
    ? "[aria-pressed='true']"
    : "#connection-import-scan";
}

function isNewConnectionDialog(dialog: StandardDialogState): boolean {
  return dialog.kind === "connection" && !dialog.connection;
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
