import type { ReactElement } from "react";
import { Alert, AlertDescription } from "#components/ui/alert";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { renameOverwriteExamples } from "./renameDialogPreviewState.js";

interface BatchRenameRiskNoticeProps {
  dialog: RenameDialogState;
}

export function BatchRenameRiskNotice({ dialog }: BatchRenameRiskNoticeProps): ReactElement {
  return (
    <>
      {dialog.operation === "copy" ? (
        <p>
          S3 copy leaves originals in place. Partial failure may leave only some destination objects
          copied. Destination conflicts use the batch policy above.
        </p>
      ) : (
        <p>
          S3 move is copy followed by delete. Originals are deleted only after their copy succeeds.
          This is not atomic; partial failure may leave data in both the source and destination.
          Destination conflicts use the batch policy above.
        </p>
      )}
      {dialog.remoteConflictPolicy === "overwrite" && (
        <Alert variant="destructive">
          <AlertDescription>
            Overwrite policy may replace existing destination objects in{" "}
            {dialog.destinationBucket || "the current bucket"}.
            <ul>
              {renameOverwriteExamples(
                dialog.rows,
                dialog.destinationPrefix,
                dialog.source.prefix,
              ).map((target) => (
                <li key={target}>{target}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
