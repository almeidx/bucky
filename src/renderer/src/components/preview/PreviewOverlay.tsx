import { useHotkeys } from "@tanstack/react-hotkeys";
import { Check, X } from "lucide-react";
import {
  type Dispatch,
  type ReactElement,
  type RefObject,
  type SetStateAction,
  useEffect,
  useRef,
  useState,
} from "react";
import { controlOrMetaHotkeys } from "../../shortcuts/appKeyboardShortcutHelpers.js";
import { Button } from "../ui/button.js";
import { Dialog, DialogContent, DialogFooter } from "../ui/dialog.js";
import { Spinner } from "../ui/spinner.js";
import { PreviewOverlayBody } from "./PreviewOverlayBody.js";
import { PreviewOverlayHeader } from "./PreviewOverlayHeader.js";
import { countPreviewTextMatches } from "./previewFind.js";
import { buildPreviewOverlayBodyModel } from "./previewOverlayBodyModel.js";
import { buildPreviewOverlayHeaderModel } from "./previewOverlayHeaderModel.js";
import { type PreviewOverlayProps, type PreviewRequestView } from "./previewOverlayTypes.js";
export type { PreviewOverlayProps, PreviewRequestView } from "./previewOverlayTypes.js";

export function PreviewOverlay({
  preview,
  previewRequest,
  onCancel,
  onClose,
  onDownload,
}: PreviewOverlayProps): ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  const { bodyRef, findInputRef, findQuery, setFindQuery } = usePreviewFind(preview?.text);
  const matchCount = countPreviewTextMatches(preview?.text, findQuery);
  const headerModel = buildPreviewOverlayHeaderModel({
    findQuery,
    matchCount,
    preview,
    previewRequest,
  });
  const bodyModel = buildPreviewOverlayBodyModel(preview);
  const footerModel = buildPreviewOverlayFooterModel(previewRequest);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DialogContent
        className="h-[min(760px,calc(100vh-4rem))] w-[min(1040px,calc(100vw-4rem))] max-w-none grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden sm:max-w-none"
        data-preview-overlay=""
        initialFocus={() => dialogRef.current}
        ref={dialogRef}
      >
        <PreviewOverlayHeader
          findInputRef={findInputRef}
          findQuery={findQuery}
          model={headerModel}
          setFindQuery={setFindQuery}
        />
        <PreviewOverlayBody
          bodyRef={bodyRef}
          findQuery={findQuery}
          model={bodyModel}
          onDownload={onDownload}
        />
        <PreviewOverlayFooter model={footerModel} onCancel={onCancel} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

interface PreviewOverlayFooterProps {
  model: PreviewOverlayFooterModel;
  onCancel(): void;
  onClose(): void;
}

export function PreviewOverlayFooter({
  model,
  onCancel,
  onClose,
}: PreviewOverlayFooterProps): ReactElement {
  return (
    <DialogFooter>
      {model.cancelButton && (
        <Button
          aria-label={model.cancelButton.ariaLabel}
          disabled={model.cancelButton.disabled}
          onClick={onCancel}
          type="button"
          variant="secondary"
        >
          {model.cancelButton.disabled ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <X data-icon="inline-start" />
          )}
          {model.cancelButton.label}
        </Button>
      )}
      <Button aria-label={model.closeButton.ariaLabel} onClick={onClose} type="button">
        <Check data-icon="inline-start" />
        {model.closeButton.label}
      </Button>
    </DialogFooter>
  );
}

interface PreviewFindState {
  bodyRef: RefObject<HTMLDivElement | null>;
  findInputRef: RefObject<HTMLInputElement | null>;
  findQuery: string;
  setFindQuery: Dispatch<SetStateAction<string>>;
}

export function usePreviewFind(previewText: string | undefined): PreviewFindState {
  const [findQuery, setFindQuery] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);

  useHotkeys(
    controlOrMetaHotkeys("F", () => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }),
    {
      ignoreInputs: false,
      preventDefault: true,
      stopPropagation: true,
      target: typeof document === "undefined" ? null : document,
    },
  );

  useEffect(() => {
    if (!findQuery) {
      return;
    }
    const firstMatch = bodyRef.current?.querySelector(".preview-find-match");
    if (firstMatch instanceof HTMLElement && typeof firstMatch.scrollIntoView === "function") {
      firstMatch.scrollIntoView({ block: "center" });
    }
  }, [findQuery, previewText]);

  return { bodyRef, findInputRef, findQuery, setFindQuery };
}

export interface PreviewOverlayFooterModel {
  cancelButton?: {
    ariaLabel: string;
    disabled: boolean;
    label: string;
  };
  closeButton: {
    ariaLabel: string;
    label: string;
  };
}

export function buildPreviewOverlayFooterModel(
  previewRequest: PreviewRequestView | undefined,
): PreviewOverlayFooterModel {
  return {
    cancelButton: previewRequest
      ? {
          ariaLabel: "Cancel preview",
          disabled: previewRequest.canceling,
          label: previewRequest.canceling ? "Canceling" : "Cancel",
        }
      : undefined,
    closeButton: {
      ariaLabel: "Close preview",
      label: "Close",
    },
  };
}
