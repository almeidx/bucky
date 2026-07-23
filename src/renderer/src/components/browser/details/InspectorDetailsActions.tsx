import type { ReactElement } from "react";
import { InspectorDetailsPrimaryActions } from "./InspectorDetailsPrimaryActions.js";
import { InspectorDetailsSecondaryActions } from "./InspectorDetailsSecondaryActions.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsActionsProps extends Pick<
  InspectorActions,
  | "onCopyS3Uri"
  | "onCopyBucket"
  | "onCopyRawKey"
  | "onDelete"
  | "onDownload"
  | "onMetadata"
  | "onPresign"
  | "onPreview"
  | "onRename"
  | "onTags"
> {
  previewPending: boolean;
}

export function InspectorDetailsActions({
  previewPending,
  onCopyBucket,
  onCopyRawKey,
  onCopyS3Uri,
  onDelete,
  onDownload,
  onMetadata,
  onPresign,
  onPreview,
  onRename,
  onTags,
}: InspectorDetailsActionsProps): ReactElement {
  return (
    <div className="m-4 flex min-w-0 gap-2">
      <InspectorDetailsPrimaryActions
        previewPending={previewPending}
        onDownload={onDownload}
        onPreview={onPreview}
      />
      <InspectorDetailsSecondaryActions
        onCopyBucket={onCopyBucket}
        onCopyRawKey={onCopyRawKey}
        onCopyS3Uri={onCopyS3Uri}
        onDelete={onDelete}
        onMetadata={onMetadata}
        onPresign={onPresign}
        onRename={onRename}
        onTags={onTags}
      />
    </div>
  );
}
