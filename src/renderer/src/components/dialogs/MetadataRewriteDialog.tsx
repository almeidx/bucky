import { ReactElement } from "react";
import { Check } from "lucide-react";
import { metadataRewriteRestoreWarning } from "../../../../shared/model.js";
import { AppButton } from "../ui/AppButton.js";
import type { DialogStateUpdater, MetadataDialogState } from "../../state/dialogStore.js";
import { MetadataRewriteFields } from "./MetadataRewriteFields.js";
import {
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
  metadataDialogWarnings,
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

  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Metadata Rewrite</h2>
      <MetadataRewriteFields dialog={dialog} form={form} setDialog={setDialog} />
      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const currentDialog = metadataDialogWithFormValues(dialog, values);
          return (
            <>
              {metadataDialogWarnings(currentDialog).map((warning) => (
                <p className="danger" key={warning}>
                  {warning}
                </p>
              ))}
              <AppButton
                aria-label="Confirm metadata rewrite"
                disabled={
                  Boolean(metadataRewriteRestoreWarning(currentDialog.storageClass)) ||
                  metadataDialogHasInvalidUserMetadata(currentDialog) ||
                  metadataDialogHasDuplicateUserMetadata(currentDialog) ||
                  !metadataDialogHasChanges(currentDialog)
                }
                type="submit"
              >
                <Check />
                Rewrite
              </AppButton>
            </>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
