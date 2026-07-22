import { Folder, KeyRound } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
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
      <Button aria-label="Copy bucket name" onClick={onCopyBucket} type="button">
        <Folder data-icon="inline-start" />
        Bucket
      </Button>
      <Button aria-label="Copy raw key" onClick={onCopyRawKey} type="button" variant="outline">
        <KeyRound data-icon="inline-start" />
        Raw key
      </Button>
    </div>
  );
}
