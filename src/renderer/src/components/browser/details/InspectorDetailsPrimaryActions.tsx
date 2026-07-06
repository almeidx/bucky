import { Download, Link } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../../ui/AppButton.js";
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
      <AppButton aria-label="Download" onClick={onDownload} title="Download" variant="primary">
        <Download />
        Download
      </AppButton>
      <AppButton aria-label="Copy S3 URI" onClick={onCopyS3Uri} title="Copy S3 URI">
        <Link />
        S3 URI
      </AppButton>
    </div>
  );
}
