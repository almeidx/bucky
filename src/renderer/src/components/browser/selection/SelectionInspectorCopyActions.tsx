import { Folder, KeyRound, Link } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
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
    <ButtonGroup className="m-4 w-[calc(100%-2rem)]">
      <Button
        aria-label="Copy bucket name"
        className="flex-1"
        disabled={!bucket}
        onClick={onCopyBucket}
        type="button"
      >
        <Folder data-icon="inline-start" />
        Bucket
      </Button>
      <Button
        aria-label="Copy selected keys"
        className="flex-1"
        onClick={onCopyKeys}
        type="button"
        variant="outline"
      >
        <KeyRound data-icon="inline-start" />
        Keys
      </Button>
      <Button
        aria-label="Copy selected S3 URIs"
        className="flex-1"
        disabled={!bucket}
        onClick={onCopyUris}
        type="button"
        variant="outline"
      >
        <Link data-icon="inline-start" />
        S3 URIs
      </Button>
    </ButtonGroup>
  );
}
