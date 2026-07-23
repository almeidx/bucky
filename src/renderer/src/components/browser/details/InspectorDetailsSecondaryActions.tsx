import { Braces, Edit3, File, Link, Tags, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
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
    <ButtonGroup className="m-4 w-[calc(100%-2rem)]" orientation="vertical">
      <Button
        aria-label="Preview object"
        disabled={previewPending}
        onClick={onPreview}
        type="button"
        variant="outline"
      >
        {previewPending ? <Spinner data-icon="inline-start" /> : <File data-icon="inline-start" />}
        {previewPending ? "Previewing" : "Preview"}
      </Button>
      <Button aria-label="Edit tags" onClick={onTags} type="button" variant="outline">
        <Tags data-icon="inline-start" />
        Tags
      </Button>
      <Button aria-label="Rewrite metadata" onClick={onMetadata} type="button" variant="outline">
        <Braces data-icon="inline-start" />
        Metadata
      </Button>
      <Button aria-label="Create presigned URL" onClick={onPresign} type="button" variant="outline">
        <Link data-icon="inline-start" />
        Presign
      </Button>
      <Button aria-label="Rename or move" onClick={onRename} type="button" variant="outline">
        <Edit3 data-icon="inline-start" />
        Rename
      </Button>
      <Button aria-label="Delete" onClick={onDelete} type="button" variant="destructive">
        <Trash2 data-icon="inline-start" />
        Delete
      </Button>
    </ButtonGroup>
  );
}
