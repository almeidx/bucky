import { Download } from "lucide-react";
import type { ReactElement, RefObject } from "react";
import { Button } from "#components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "#components/ui/empty";
import { Spinner } from "#components/ui/spinner";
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
          <Spinner />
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
    <Empty className="h-full min-h-[120px]">
      <EmptyHeader>
        <EmptyDescription>{model.message}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          aria-label={model.downloadAriaLabel}
          className="gap-1.5 px-2.5 py-1.5"
          onClick={onDownload}
          type="button"
          variant="outline"
        >
          <Download data-icon="inline-start" />
          {model.downloadLabel}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
