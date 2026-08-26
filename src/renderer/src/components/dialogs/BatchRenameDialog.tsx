import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { renameDestinationKeyForRow } from "../../../../shared/modelRenamePlan.js";
import type { RenameDialogState } from "../../state/dialogStore.js";
import { formatS3UriForDisplay, pluralize } from "../../formatters.js";
import { DescriptionList } from "../DescriptionList.js";
import { PreviewItemList } from "../PreviewItemList.js";
import { Alert, AlertDescription } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Spinner } from "../ui/spinner.js";
import { BatchRenameDestinationControls } from "./BatchRenameDestinationControls.js";
import { BatchRenameTypedConfirmation } from "./BatchRenameTypedConfirmation.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { renameOverwriteExamples } from "./renameDialogPreviewState.js";
import { effectiveRenameDestinationBucket, isRenameDisabled } from "./renameDialogSubmitState.js";
import {
  type RenameDialogFormApi,
  type RenameDialogFormFieldChange,
  renameDialogWithFormValues,
} from "./useRenameDialogForm.js";

interface BatchRenameDialogProps {
  dialog: RenameDialogState;
  form: RenameDialogFormApi;
  onFieldChange: RenameDialogFormFieldChange;
}

export function BatchRenameDialog({
  dialog,
  form,
  onFieldChange,
}: BatchRenameDialogProps): ReactElement {
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const operationLabel = dialog.operation === "copy" ? "Copy" : "Move";

  return (
    <form
      aria-busy={isSubmitting}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting) {
          return;
        }
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={dialog.error}>
        <DialogHeader>
          <DialogTitle>{operationLabel} objects</DialogTitle>
          <DialogDescription className="sr-only">
            Review the destination and conflict handling before queueing this{" "}
            {operationLabel.toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <form.Subscribe selector={(state) => state.values}>
          {(values) => <BatchRenameSummary dialog={renameDialogWithFormValues(dialog, values)} />}
        </form.Subscribe>
        <BatchRenameDestinationControls dialog={dialog} form={form} onFieldChange={onFieldChange} />
        <form.Subscribe selector={(state) => state.values}>
          {(values) => (
            <BatchRenameRiskNotice dialog={renameDialogWithFormValues(dialog, values)} />
          )}
        </form.Subscribe>
        <BatchRenameTypedConfirmation dialog={dialog} form={form} onFieldChange={onFieldChange} />
      </DialogScrollableBody>
      <DialogFormFooter>
        <DialogFormCancelButton disabled={isSubmitting} />
        <form.Subscribe
          selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
        >
          {([values, canSubmit, isSubmitting]) => (
            <Button
              aria-label={
                isSubmitting ? `Queueing ${operationLabel.toLowerCase()}` : operationLabel
              }
              disabled={
                !canSubmit ||
                isSubmitting ||
                isRenameDisabled(renameDialogWithFormValues(dialog, values))
              }
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" />
              )}
              {isSubmitting ? `Queueing ${operationLabel.toLowerCase()}…` : operationLabel}
            </Button>
          )}
        </form.Subscribe>
      </DialogFormFooter>
    </form>
  );
}

function BatchRenameSummary({ dialog }: { dialog: RenameDialogState }): ReactElement {
  const firstRow = dialog.rows[0];
  const destinationKey = firstRow
    ? renameDestinationKeyForRow(firstRow, dialog.destinationPrefix, dialog.source.prefix)
    : dialog.destinationPrefix;
  const mapping = firstRow
    ? `${firstRow.key} → ${firstRow.type === "prefix" ? dialog.destinationPrefix || "(bucket root)" : destinationKey}`
    : undefined;
  const resolvedDestinationKey =
    firstRow?.type === "prefix" ? dialog.destinationPrefix : destinationKey;
  return (
    <DescriptionList
      aria-label={`${dialog.operation === "copy" ? "Copy" : "Move"} review`}
      items={[
        { label: "Selected", value: pluralize(dialog.rows.length, "item") },
        {
          label: "Source URI",
          value: formatS3UriForDisplay(dialog.source.bucket, dialog.source.prefix),
        },
        {
          label: "Destination URI",
          value: formatS3UriForDisplay(
            effectiveRenameDestinationBucket(dialog),
            resolvedDestinationKey,
          ),
        },
        ...(mapping ? [{ label: "Example mapping", value: mapping }] : []),
      ]}
    />
  );
}

interface BatchRenameRiskNoticeProps {
  dialog: RenameDialogState;
}

function BatchRenameRiskNotice({ dialog }: BatchRenameRiskNoticeProps): ReactElement {
  return (
    <>
      {dialog.operation === "move" && (
        <Alert>
          <AlertDescription>
            Move copies each object, then deletes its original. It is not atomic; partial failure
            can leave objects in both locations.
          </AlertDescription>
        </Alert>
      )}
      {dialog.remoteConflictPolicy === "overwrite" && (
        <Alert variant="destructive">
          <AlertDescription>
            Overwrite policy may replace existing destination objects in{" "}
            {effectiveRenameDestinationBucket(dialog)}.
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
