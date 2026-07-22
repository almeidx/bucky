import { Folder, KeyRound, Link } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { InspectorActions } from "../details/inspectorTypes.js";

interface SelectionInspectorCopyActionsProps extends Pick<
  InspectorActions,
  "onCopyBucket" | "onCopyKeys" | "onCopyUris"
> {
  bucket?: string;
}

export function SelectionInspectorCopyActions({
  bucket,
  onCopyBucket,
  onCopyKeys,
  onCopyUris,
}: SelectionInspectorCopyActionsProps): ReactElement {
  return (
    <div className="inspector-actions selection-copy-actions">
      <Button aria-label="Copy bucket name" disabled={!bucket} onClick={onCopyBucket} type="button">
        <Folder data-icon="inline-start" />
        Bucket
      </Button>
      <Button aria-label="Copy selected keys" onClick={onCopyKeys} type="button" variant="outline">
        <KeyRound data-icon="inline-start" />
        Keys
      </Button>
      <Button
        aria-label="Copy selected S3 URIs"
        disabled={!bucket}
        onClick={onCopyUris}
        type="button"
        variant="outline"
      >
        <Link data-icon="inline-start" />
        S3 URIs
      </Button>
    </div>
  );
}
