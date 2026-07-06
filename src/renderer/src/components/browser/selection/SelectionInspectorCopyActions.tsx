import { Folder, KeyRound, Link } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../../ui/AppButton.js";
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
      <AppButton
        aria-label="Copy bucket name"
        disabled={!bucket}
        onClick={onCopyBucket}
        variant="primary"
      >
        <Folder />
        Bucket
      </AppButton>
      <AppButton aria-label="Copy selected keys" onClick={onCopyKeys}>
        <KeyRound />
        Keys
      </AppButton>
      <AppButton aria-label="Copy selected S3 URIs" disabled={!bucket} onClick={onCopyUris}>
        <Link />
        S3 URIs
      </AppButton>
    </div>
  );
}
