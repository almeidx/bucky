import { ReactElement } from "react";
import { Check } from "lucide-react";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { metadataRewriteRestoreWarning } from "../../../../shared/model.js";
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
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Metadata Rewrite</DialogTitle>
      </DialogHeader>
      <MetadataRewriteFields dialog={dialog} form={form} setDialog={setDialog} />
      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const currentDialog = metadataDialogWithFormValues(dialog, values);
          return (
            <>
              {metadataDialogWarnings(currentDialog).map((warning) => (
                <Alert key={warning} variant="destructive">
                  <AlertDescription>{warning}</AlertDescription>
                </Alert>
              ))}
              <DialogFooter>
                <Button
                  aria-label="Confirm metadata rewrite"
                  disabled={
                    Boolean(metadataRewriteRestoreWarning(currentDialog.storageClass)) ||
                    metadataDialogHasInvalidUserMetadata(currentDialog) ||
                    metadataDialogHasDuplicateUserMetadata(currentDialog) ||
                    !metadataDialogHasChanges(currentDialog)
                  }
                  type="submit"
                  variant="outline"
                >
                  <Check data-icon="inline-start" />
                  Rewrite
                </Button>
              </DialogFooter>
            </>
          );
        }}
      </form.Subscribe>
    </form>
  );
}
