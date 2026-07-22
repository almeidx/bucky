import { type ReactElement, useRef } from "react";
import { Dialog, DialogContent, DialogTitle } from "../ui/dialog.js";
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
        className="preview-popover"
        initialFocus={() => dialogRef.current}
        ref={dialogRef}
        showCloseButton={false}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <DialogTitle className="sr-only">Object preview</DialogTitle>
        <PreviewOverlayHeader
          findInputRef={findInputRef}
          findQuery={findQuery}
          model={headerModel}
          setFindQuery={setFindQuery}
          onClose={onClose}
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
