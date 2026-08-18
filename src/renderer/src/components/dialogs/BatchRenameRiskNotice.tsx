import type { ReactElement } from "react";
import { PreviewItemList } from "#components/PreviewItemList";
import { Alert, AlertDescription } from "#components/ui/alert";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { renameOverwriteExamples } from "./renameDialogPreviewState.js";

interface BatchRenameRiskNoticeProps {
  dialog: RenameDialogState;
}

export function BatchRenameRiskNotice({ dialog }: BatchRenameRiskNoticeProps): ReactElement {
  return (
    <>
      <Alert>
        <AlertDescription>
          {dialog.operation === "copy"
            ? "S3 copy leaves originals in place. Partial failure may copy only some destination objects."
            : "S3 move is copy followed by delete. Originals are deleted only after each copy succeeds. The operation is not atomic, so partial failure may leave data in both locations."}
        </AlertDescription>
      </Alert>
      {dialog.remoteConflictPolicy === "overwrite" && (
        <Alert variant="destructive">
          <AlertDescription>
            Overwrite policy may replace existing destination objects in{" "}
            {dialog.destinationBucket || "the current bucket"}.
            <PreviewItemList
              aria-label="Objects that may be overwritten"
              items={renameOverwriteExamples(
                dialog.rows,
                dialog.destinationPrefix,
                dialog.source.prefix,
              )}
            />
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
