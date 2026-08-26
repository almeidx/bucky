import { Download } from "lucide-react";
import { type ReactElement, type RefObject, useState } from "react";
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
import { useDownloadAttempt } from "../../state/requestLifecycleStore.js";

interface PreviewOverlayBodyProps {
  activeMatchIndex: number;
  bodyRef: RefObject<HTMLDivElement | null>;
  findQuery: string;
  model: PreviewOverlayBodyModel;
  onDownload(): void;
}

export function PreviewOverlayBody({
  activeMatchIndex,
  bodyRef,
  findQuery,
  model,
  onDownload,
}: PreviewOverlayBodyProps): ReactElement {
  return (
    <ScrollArea className="min-h-0 min-w-0">
      <div className="h-full min-w-0" data-preview-body="" ref={bodyRef}>
        <output aria-atomic="true" aria-live="polite" className="sr-only">
          {model.kind === "message" ? model.message : ""}
        </output>
        {model.kind !== "loading" ? (
          <PreviewPane
            activeMatchIndex={activeMatchIndex}
            findQuery={findQuery}
            model={model}
            onDownload={onDownload}
          />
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
  activeMatchIndex,
  findQuery,
  model,
  onDownload,
}: {
  activeMatchIndex: number;
  findQuery: string;
  model: Exclude<PreviewOverlayBodyModel, { kind: "loading" }>;
  onDownload(): void;
}): ReactElement {
  if (model.kind === "image") {
    return <PreviewImage key={model.dataUrl} model={model} onDownload={onDownload} />;
  }
  if (model.kind === "text") {
    return (
      <pre className="preview-text min-w-0 max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
        {highlightPreviewText(model.text, findQuery, activeMatchIndex)}
      </pre>
    );
  }
  return <PreviewMessage model={model} onDownload={onDownload} />;
}

function PreviewImage({
  model,
  onDownload,
}: {
  model: Extract<PreviewOverlayBodyModel, { kind: "image" }>;
  onDownload(): void;
}): ReactElement {
  const [loadFailed, setLoadFailed] = useState(false);

  return (
    <>
      <output aria-atomic="true" aria-live="polite" className="sr-only">
        {loadFailed ? "Preview unavailable." : ""}
      </output>
      {loadFailed ? (
        <PreviewMessage
          model={{
            downloadAriaLabel: "Download object",
            downloadLabel: "Download",
            kind: "message",
            message: "Preview unavailable.",
          }}
          onDownload={onDownload}
        />
      ) : (
        <img
          className="mx-auto block max-h-full max-w-full object-contain"
          src={model.dataUrl}
          alt={model.alt}
          onError={() => setLoadFailed(true)}
        />
      )}
    </>
  );
}

function PreviewMessage({
  model,
  onDownload,
}: {
  model: Extract<PreviewOverlayBodyModel, { kind: "message" }>;
  onDownload(): void;
}): ReactElement {
  const downloadPending = Boolean(useDownloadAttempt());
  return (
    <Empty className="h-full min-h-[120px]">
      <EmptyHeader>
        <EmptyDescription className="break-words [overflow-wrap:anywhere]">
          {model.message}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          aria-label={downloadPending ? "Preparing download" : model.downloadAriaLabel}
          disabled={downloadPending}
          onClick={onDownload}
          type="button"
          variant="outline"
        >
          {downloadPending ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Download data-icon="inline-start" />
          )}
          {downloadPending ? "Preparing" : model.downloadLabel}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
