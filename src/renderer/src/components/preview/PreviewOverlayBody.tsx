import { Download } from "lucide-react";
import type { ReactElement, RefObject } from "react";
import { Button } from "#components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "#components/ui/empty";
import { ScrollArea } from "#components/ui/scroll-area";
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
    <ScrollArea className="min-h-0">
      <div className="h-full" data-preview-body="" ref={bodyRef}>
        {model.kind !== "loading" ? (
          <PreviewPane findQuery={findQuery} model={model} onDownload={onDownload} />
        ) : (
          <Empty className="h-full min-h-[120px]">
            <EmptyHeader>
              <EmptyMedia>
                <Spinner />
              </EmptyMedia>
              <EmptyDescription>{model.message}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </ScrollArea>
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
    return (
      <img
        className="mx-auto max-h-full max-w-full object-contain"
        src={model.dataUrl}
        alt={model.alt}
      />
    );
  }
  if (model.kind === "text") {
    return (
      <pre className="preview-text whitespace-pre-wrap">
        {highlightPreviewText(model.text, findQuery)}
      </pre>
    );
  }
  return (
    <Empty className="h-full min-h-[120px]">
      <EmptyHeader>
        <EmptyDescription>{model.message}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          aria-label={model.downloadAriaLabel}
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
