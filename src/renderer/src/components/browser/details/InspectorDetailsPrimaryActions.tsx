import { Download, File } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsPrimaryActionsProps extends Pick<
  InspectorActions,
  "onDownload" | "onPreview"
> {
  previewPending: boolean;
}

export function InspectorDetailsPrimaryActions({
  onDownload,
  onPreview,
  previewPending,
}: InspectorDetailsPrimaryActionsProps): ReactElement {
  return (
    <ButtonGroup aria-label="Primary object actions" className="min-w-0 flex-1">
      <Button aria-label="Download" className="flex-1" onClick={onDownload} size="sm" type="button">
        <Download data-icon="inline-start" />
        Download
      </Button>
      <Button
        aria-label="Preview object"
        className="flex-1"
        disabled={previewPending}
        onClick={onPreview}
        size="sm"
        type="button"
        variant="outline"
      >
        {previewPending ? <Spinner data-icon="inline-start" /> : <File data-icon="inline-start" />}
        {previewPending ? "Previewing" : "Preview"}
      </Button>
    </ButtonGroup>
  );
}
