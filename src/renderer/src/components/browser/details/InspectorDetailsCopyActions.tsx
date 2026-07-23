import { Folder, KeyRound } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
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
    <ButtonGroup className="m-4 w-[calc(100%-2rem)]">
      <Button aria-label="Copy bucket name" className="flex-1" onClick={onCopyBucket} type="button">
        <Folder data-icon="inline-start" />
        Bucket
      </Button>
      <Button
        aria-label="Copy raw key"
        className="flex-1"
        onClick={onCopyRawKey}
        type="button"
        variant="outline"
      >
        <KeyRound data-icon="inline-start" />
        Raw key
      </Button>
    </ButtonGroup>
  );
}
