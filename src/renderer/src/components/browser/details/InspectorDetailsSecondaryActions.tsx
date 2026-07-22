import { Braces, Edit3, File, Link, Tags, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Spinner } from "#components/ui/spinner";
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
      <AppButton
        aria-label="Preview object"
        disabled={previewPending}
        icon={previewPending ? <Spinner /> : <File />}
        onClick={onPreview}
      >
        {previewPending ? "Previewing" : "Preview"}
      </AppButton>
      <AppButton aria-label="Edit tags" icon={<Tags />} onClick={onTags}>
        Tags
      </AppButton>
      <AppButton aria-label="Rewrite metadata" icon={<Braces />} onClick={onMetadata}>
        Metadata
      </AppButton>
      <AppButton aria-label="Create presigned URL" icon={<Link />} onClick={onPresign}>
        Presign
      </AppButton>
      <AppButton
        aria-label="Rename or move"
        icon={<Edit3 />}
        onClick={onRename}
        title="Rename or move"
      >
        Rename
      </AppButton>
      <AppButton aria-label="Delete" icon={<Trash2 />} onClick={onDelete} title="Delete">
        Delete
      </AppButton>
    </div>
  );
}
