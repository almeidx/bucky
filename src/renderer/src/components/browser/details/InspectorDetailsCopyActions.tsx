import { Folder, KeyRound } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../../ui/AppButton.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsCopyActionsProps extends Pick<
  InspectorActions,
  "onCopyBucket" | "onCopyRawKey"
> {}

export function InspectorDetailsCopyActions({
  onCopyBucket,
  onCopyRawKey,
}: InspectorDetailsCopyActionsProps): ReactElement {
  return (
    <div className="inspector-actions selection-copy-actions">
      <AppButton
        aria-label="Copy bucket name"
        icon={<Folder />}
        onClick={onCopyBucket}
        variant="primary"
      >
        Bucket
      </AppButton>
      <AppButton aria-label="Copy raw key" icon={<KeyRound />} onClick={onCopyRawKey}>
        Raw key
      </AppButton>
    </div>
  );
}
