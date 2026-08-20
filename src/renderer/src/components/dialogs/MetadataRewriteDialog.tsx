import { useStore } from "@tanstack/react-form";
import { ReactElement } from "react";
import { Check } from "lucide-react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { metadataRewriteRestoreWarning } from "../../../../shared/modelMetadata.js";
import type { DialogStateUpdater, MetadataDialogState } from "../../state/dialogStore.js";
import { MetadataRewriteFields } from "./MetadataRewriteFields.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import {
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
  metadataDialogOperationalWarnings,
  metadataDialogUserMetadataWarnings,
} from "./metadataRewriteValidationState.js";
import { metadataDialogWithFormValues, useMetadataRewriteForm } from "./useMetadataRewriteForm.js";

interface MetadataRewriteDialogProps {
  dialog: MetadataDialogState;
  setDialog(value: DialogStateUpdater): void;
  confirmMetadata(): Promise<void>;
}

export function MetadataRewriteDialog({
  dialog,
  setDialog,
  confirmMetadata,
}: MetadataRewriteDialogProps): ReactElement {
  const form = useMetadataRewriteForm({ confirmMetadata, dialog });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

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
          <DialogTitle>Metadata Rewrite</DialogTitle>
          <DialogDescription>
            Saving replaces the object&apos;s current headers and user metadata.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <form.Subscribe
        selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
      >
        {([values, canSubmit, isSubmitting]) => {
          const currentDialog = metadataDialogWithFormValues(dialog, values);
          const userMetadataWarnings = metadataDialogUserMetadataWarnings(currentDialog);
          const [rewriteGuidance, ...blockingWarnings] =
            metadataDialogOperationalWarnings(currentDialog);
          return (
            <>
              <DialogScrollableBody>
                <MetadataRewriteFields
                  dialog={dialog}
                  form={form}
                  setDialog={setDialog}
                  userMetadataWarnings={userMetadataWarnings}
                />
                {rewriteGuidance && (
                  <Alert>
                    <AlertDescription>{rewriteGuidance}</AlertDescription>
                  </Alert>
                )}
                {blockingWarnings.map((warning) => (
                  <Alert key={warning} variant="destructive">
                    <AlertDescription>{warning}</AlertDescription>
                  </Alert>
                ))}
              </DialogScrollableBody>
              <DialogFormFooter>
                <DialogFormCancelButton disabled={isSubmitting} />
                <Button
                  aria-label={isSubmitting ? "Rewriting metadata" : "Confirm metadata rewrite"}
                  disabled={
                    !canSubmit ||
                    isSubmitting ||
                    Boolean(metadataRewriteRestoreWarning(currentDialog.storageClass)) ||
                    metadataDialogHasInvalidUserMetadata(currentDialog) ||
                    metadataDialogHasDuplicateUserMetadata(currentDialog) ||
                    !metadataDialogHasChanges(currentDialog)
                  }
                  type="submit"
                >
                  {isSubmitting ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Check data-icon="inline-start" />
                  )}
                  {isSubmitting ? "Rewriting" : "Rewrite"}
                </Button>
              </DialogFormFooter>
            </>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
