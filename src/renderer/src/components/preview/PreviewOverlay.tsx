import type { ReactElement } from "react";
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
    <div
      className="modal-backdrop preview-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <dialog aria-label="Object preview" aria-modal="true" className="preview-popover" open>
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
      </dialog>
    </div>
  );
}
