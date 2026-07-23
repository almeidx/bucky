import { type ReactElement, useRef } from "react";
import { Dialog, DialogContent } from "../ui/dialog.js";
import { PreviewOverlayBody } from "./PreviewOverlayBody.js";
import { PreviewOverlayFooter } from "./PreviewOverlayFooter.js";
import { PreviewOverlayHeader } from "./PreviewOverlayHeader.js";
import { countPreviewTextMatches } from "./previewFind.js";
import { buildPreviewOverlayBodyModel } from "./previewOverlayBodyModel.js";
import { buildPreviewOverlayFooterModel } from "./previewOverlayFooterModel.js";
import { buildPreviewOverlayHeaderModel } from "./previewOverlayHeaderModel.js";
import type { PreviewOverlayProps } from "./previewOverlayTypes.js";
import { usePreviewFind } from "./usePreviewFind.js";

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
