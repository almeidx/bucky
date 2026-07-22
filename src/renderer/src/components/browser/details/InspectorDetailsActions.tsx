import type { ReactElement } from "react";
import { Separator } from "#components/ui/separator";
import { InspectorDetailsPrimaryActions } from "./InspectorDetailsPrimaryActions.js";
import { InspectorDetailsSecondaryActions } from "./InspectorDetailsSecondaryActions.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsActionsProps extends Pick<
  InspectorActions,
  | "onCopyS3Uri"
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

export { InspectorDetailsCopyActions } from "./InspectorDetailsCopyActions.js";

export function InspectorDetailsActions({
  previewPending,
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
    <>
      <InspectorDetailsPrimaryActions onCopyS3Uri={onCopyS3Uri} onDownload={onDownload} />
      <Separator />
      <InspectorDetailsSecondaryActions
        previewPending={previewPending}
        onDelete={onDelete}
        onMetadata={onMetadata}
        onPresign={onPresign}
        onPreview={onPreview}
        onRename={onRename}
        onTags={onTags}
      />
    </>
  );
}
