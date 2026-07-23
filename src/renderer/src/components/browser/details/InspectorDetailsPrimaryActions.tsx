import { Download, Link } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsPrimaryActionsProps extends Pick<
  InspectorActions,
  "onCopyS3Uri" | "onDownload"
> {}

export function InspectorDetailsPrimaryActions({
  onCopyS3Uri,
  onDownload,
}: InspectorDetailsPrimaryActionsProps): ReactElement {
  return (
    <ButtonGroup className="m-4 w-[calc(100%-2rem)]">
      <Button aria-label="Download" className="flex-1" onClick={onDownload} type="button">
        <Download data-icon="inline-start" />
        Download
      </Button>
      <Button
        aria-label="Copy S3 URI"
        className="flex-1"
        onClick={onCopyS3Uri}
        type="button"
        variant="outline"
      >
        <Link data-icon="inline-start" />
        S3 URI
      </Button>
    </ButtonGroup>
  );
}
