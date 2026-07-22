import { Download, Link } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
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
    <div className="inspector-actions inspector-primary-actions">
      <Button aria-label="Download" onClick={onDownload} type="button">
        <Download data-icon="inline-start" />
        Download
      </Button>
      <Button aria-label="Copy S3 URI" onClick={onCopyS3Uri} type="button" variant="outline">
        <Link data-icon="inline-start" />
        S3 URI
      </Button>
    </div>
  );
}
