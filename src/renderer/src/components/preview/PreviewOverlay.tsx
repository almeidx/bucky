import { useHotkeys } from "@tanstack/react-hotkeys";
import { X } from "lucide-react";
import { type ReactElement, type RefObject, useEffect, useRef, useState } from "react";
import { controlOrMetaHotkeys } from "../../shortcuts/appKeyboardShortcutHelpers.js";
import { Button } from "../ui/button.js";
import { Dialog, DialogClose, DialogContent, DialogFooter } from "../ui/dialog.js";
import { Spinner } from "../ui/spinner.js";
import { PreviewOverlayBody } from "./PreviewOverlayBody.js";
import { PreviewOverlayHeader } from "./PreviewOverlayHeader.js";
import { countPreviewTextMatches } from "./previewFind.js";
import { buildPreviewOverlayBodyModel } from "./previewOverlayBodyModel.js";
import { buildPreviewOverlayHeaderModel } from "./previewOverlayHeaderModel.js";
import type { PreviewOverlayProps, PreviewRequestView } from "./previewOverlayTypes.js";

export function PreviewOverlay({
  preview,
  previewRequest,
  onCancel,
  onClose,
  onDownload,
}: PreviewOverlayProps): ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  const {
    activeMatchIndex,
    bodyRef,
    findInputRef,
    findQuery,
    matchCount,
    moveToNextMatch,
    moveToPreviousMatch,
    setFindQuery,
  } = usePreviewFind(preview?.text);
  const headerModel = buildPreviewOverlayHeaderModel({
    activeMatchIndex,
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
        className="h-[min(760px,calc(100dvh-2rem))] w-[min(1040px,calc(100vw-2rem))] max-w-none grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-none"
        data-preview-overlay=""
        initialFocus={() => dialogRef.current}
        ref={dialogRef}
        showCloseButton={false}
      >
        <PreviewOverlayHeader
          findInputRef={findInputRef}
          findQuery={findQuery}
          model={headerModel}
          onNextMatch={moveToNextMatch}
          onPreviousMatch={moveToPreviousMatch}
          setFindQuery={setFindQuery}
        />
        <PreviewOverlayBody
          activeMatchIndex={activeMatchIndex}
          bodyRef={bodyRef}
          findQuery={findQuery}
          model={bodyModel}
          onDownload={onDownload}
        />
        <PreviewOverlayFooter model={footerModel} onCancel={onCancel} />
        <DialogClose
          render={
            <Button
              aria-label="Close preview"
              className="absolute top-2 right-2"
              size="icon-sm"
              type="button"
              variant="ghost"
            />
          }
        >
          <X data-icon="inline-start" />
          <span className="sr-only">Close preview</span>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

interface PreviewOverlayFooterProps {
  model: PreviewOverlayFooterModel;
  onCancel(): void;
}

function PreviewOverlayFooter({ model, onCancel }: PreviewOverlayFooterProps): ReactElement | null {
  if (!model.cancelButton) {
    return null;
  }
  return (
    <DialogFooter>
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
    </DialogFooter>
  );
}

interface PreviewFindState {
  activeMatchIndex: number;
  bodyRef: RefObject<HTMLDivElement | null>;
  findInputRef: RefObject<HTMLInputElement | null>;
  findQuery: string;
  matchCount: number;
  moveToNextMatch(): void;
  moveToPreviousMatch(): void;
  setFindQuery(value: string): void;
}

function usePreviewFind(previewText: string | undefined): PreviewFindState {
  const [findQuery, setFindQuery] = useState("");
  const [activeMatchState, setActiveMatchState] = useState({ index: 0, previewText });
  const bodyRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const matchCount = countPreviewTextMatches(previewText, findQuery);
  const storedActiveMatchIndex =
    activeMatchState.previewText === previewText ? activeMatchState.index : 0;
  const activeMatchIndex = matchCount === 0 ? 0 : Math.min(storedActiveMatchIndex, matchCount - 1);

  useHotkeys(
    controlOrMetaHotkeys("F", () => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }),
    {
      enabled: previewText !== undefined,
      ignoreInputs: false,
      preventDefault: true,
      stopPropagation: true,
      target: typeof document === "undefined" ? null : document,
    },
  );

  useEffect(() => {
    const currentMatch = bodyRef.current?.querySelector('.preview-find-match[aria-current="true"]');
    if (currentMatch instanceof HTMLElement && typeof currentMatch.scrollIntoView === "function") {
      currentMatch.scrollIntoView({ block: "center" });
    }
  }, [activeMatchIndex, findQuery, previewText]);

  function moveMatch(offset: number): void {
    setActiveMatchState({
      index: matchCount === 0 ? 0 : (activeMatchIndex + offset + matchCount) % matchCount,
      previewText,
    });
  }

  return {
    activeMatchIndex,
    bodyRef,
    findInputRef,
    findQuery,
    matchCount,
    moveToNextMatch: () => moveMatch(1),
    moveToPreviousMatch: () => moveMatch(-1),
    setFindQuery: (value) => {
      setFindQuery(value);
      setActiveMatchState({ index: 0, previewText });
    },
  };
}

export interface PreviewOverlayFooterModel {
  cancelButton?: {
    ariaLabel: string;
    disabled: boolean;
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
  };
}
