import { Braces, Edit3, File, Link, Loader2, Tags, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../../ui/AppButton.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsSecondaryActionsProps extends Pick<
  InspectorActions,
  "onDelete" | "onMetadata" | "onPresign" | "onPreview" | "onRename" | "onTags"
> {
  previewPending: boolean;
}

export function InspectorDetailsSecondaryActions({
  previewPending,
  onDelete,
  onMetadata,
  onPresign,
  onPreview,
  onRename,
  onTags,
}: InspectorDetailsSecondaryActionsProps): ReactElement {
  return (
    <div className="inspector-actions inspector-secondary-actions">
      <AppButton aria-label="Preview object" disabled={previewPending} onClick={onPreview}>
        {previewPending ? <Loader2 className="spin" /> : <File />}
        {previewPending ? "Previewing" : "Preview"}
      </AppButton>
      <AppButton aria-label="Edit tags" onClick={onTags}>
        <Tags />
        Tags
      </AppButton>
      <AppButton aria-label="Rewrite metadata" onClick={onMetadata}>
        <Braces />
        Metadata
      </AppButton>
      <AppButton aria-label="Create presigned URL" onClick={onPresign}>
        <Link />
        Presign
      </AppButton>
      <AppButton aria-label="Rename or move" onClick={onRename} title="Rename or move">
        <Edit3 />
        Rename
      </AppButton>
      <AppButton aria-label="Delete" onClick={onDelete} title="Delete">
        <Trash2 />
        Delete
      </AppButton>
    </div>
  );
}
