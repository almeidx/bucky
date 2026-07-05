import { Download, Loader2 } from "lucide-react";
import type { ReactElement, RefObject } from "react";
import { AppButton } from "../ui/AppButton.js";
import { highlightPreviewText } from "./previewFind.js";
import type { PreviewOverlayBodyModel } from "./previewOverlayBodyModel.js";

interface PreviewOverlayBodyProps {
  bodyRef: RefObject<HTMLDivElement | null>;
  findQuery: string;
  model: PreviewOverlayBodyModel;
  onDownload(): void;
}

export function PreviewOverlayBody({
  bodyRef,
  findQuery,
  model,
  onDownload,
}: PreviewOverlayBodyProps): ReactElement {
  return (
    <div className="preview-popover-body" ref={bodyRef}>
      {model.kind !== "loading" ? (
        <PreviewPane findQuery={findQuery} model={model} onDownload={onDownload} />
      ) : (
        <div className="preview-loading">
          <Loader2 className="spin" />
          <span>{model.message}</span>
        </div>
      )}
    </div>
  );
}

function PreviewPane({
  findQuery,
  model,
  onDownload,
}: {
  findQuery: string;
  model: Exclude<PreviewOverlayBodyModel, { kind: "loading" }>;
  onDownload(): void;
}): ReactElement {
  if (model.kind === "image") {
    return <img className="preview-image" src={model.dataUrl} alt={model.alt} />;
  }
  if (model.kind === "text") {
    return <pre className="preview-text">{highlightPreviewText(model.text, findQuery)}</pre>;
  }
  return (
    <div className="preview-message">
      <span>{model.message}</span>
      <AppButton
        aria-label={model.downloadAriaLabel}
        className="gap-1.5 px-2.5 py-1.5"
        onClick={onDownload}
        type="button"
      >
        <Download />
        {model.downloadLabel}
      </AppButton>
    </div>
  );
}
