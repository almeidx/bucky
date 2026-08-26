import { captureActiveElement } from "./dialogReturnFocus.js";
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
  const returnFocusRef = useRef(captureActiveElement());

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
          setDialog({ kind: "none" });
        }
      }}
    >
      <AlertDialogContent
        ref={contentRef}
        finalFocus={
          dialog.kind === "confirm-delete-bucket"
            ? () => resolveBucketDeleteFinalFocus(dialog.bucket.name, returnFocusRef.current)
            : dialog.kind === "region-mismatch"
              ? () => resolveRegionAdoptionFinalFocus(dialog.retryPath, returnFocusRef.current)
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

function resolveRegionAdoptionFinalFocus(
  retryPath: string | undefined,
  initialTarget: HTMLElement | null,
): HTMLElement | null {
  if (retryPath !== undefined) {
    return document.querySelector<HTMLElement>("[aria-label='Path or S3 URI']");
  }
  if (initialTarget?.isConnected) {
    return initialTarget;
  }
  return document.querySelector<HTMLElement>("[aria-label='Path or S3 URI']");
}

function findBucketTarget(selector: string, bucketName: string): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (element) =>
      element.dataset.bucketActionName === bucketName || element.dataset.bucketName === bucketName,
  );
}

function resolveBucketDeleteFinalFocus(
  bucketName: string,
  initialTarget: HTMLElement | null,
): HTMLElement | null {
  if (initialTarget?.isConnected) {
    return initialTarget;
  }
  return (
    findBucketTarget("[data-bucket-action-name]", bucketName) ??
    findBucketTarget("[data-bucket-name]", bucketName) ??
    document.querySelector<HTMLElement>("[data-bucket-action-name]") ??
    document.querySelector<HTMLElement>("[data-bucket-name]") ??
    document.querySelector<HTMLElement>("[data-bucket-actions-trigger]") ??
    document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']")
  );
}
