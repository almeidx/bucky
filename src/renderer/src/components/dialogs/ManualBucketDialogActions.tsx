import type { ReactElement } from "react";
import { Check, FolderOpen } from "lucide-react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { normalizeManualBucketName } from "./dialogHelpers.js";
import type {
  ManualBucketDialogFormApi,
  ManualBucketSubmitIntent,
} from "./useManualBucketDialogForm.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";

interface ManualBucketDialogActionsProps {
  form: ManualBucketDialogFormApi;
  submitIntent?: ManualBucketSubmitIntent;
}

export function ManualBucketDialogActions({
  form,
  submitIntent,
}: ManualBucketDialogActionsProps): ReactElement {
  return (
    <form.Subscribe
      selector={(state) => [state.values.bucket, state.canSubmit, state.isSubmitting] as const}
    >
      {([bucket, canSubmit, isSubmitting]) => {
        const hasValidBucketName = Boolean(normalizeManualBucketName(bucket));
        const savePending = isSubmitting && submitIntent === "save";
        const saveAndOpenPending = isSubmitting && submitIntent === "save-and-open";
        return (
          <DialogFormFooter>
            <DialogFormCancelButton disabled={isSubmitting} />
            <ButtonGroup aria-label="Save manual bucket options" className="w-full sm:w-fit">
              <Button
                aria-label={savePending ? "Saving manual bucket" : "Save manual bucket"}
                className="min-w-0 flex-1 sm:flex-none"
                disabled={!canSubmit || !hasValidBucketName || isSubmitting}
                onClick={() => {
                  if (!form.state.isSubmitting) {
                    void form.handleSubmit({ openAfterSave: false });
                  }
                }}
                type="button"
                variant="secondary"
              >
                {savePending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Check data-icon="inline-start" />
                )}
                {savePending ? "Saving" : "Save"}
              </Button>
              <Button
                aria-label={
                  saveAndOpenPending
                    ? "Saving and opening manual bucket"
                    : "Save and open manual bucket"
                }
                className="min-w-0 flex-1 sm:flex-none"
                disabled={!canSubmit || !hasValidBucketName || isSubmitting}
                type="submit"
              >
                {saveAndOpenPending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <FolderOpen data-icon="inline-start" />
                )}
                {saveAndOpenPending ? "Saving and Opening" : "Save and Open"}
              </Button>
            </ButtonGroup>
          </DialogFormFooter>
        );
      }}
    </form.Subscribe>
  );
}
