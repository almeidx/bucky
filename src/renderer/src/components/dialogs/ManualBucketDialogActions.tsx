import type { ReactElement } from "react";
import { Check, FolderOpen } from "lucide-react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { DialogFooter } from "../ui/dialog.js";
import { normalizeManualBucketName } from "./dialogHelpers.js";
import type { ManualBucketDialogFormApi } from "./useManualBucketDialogForm.js";

interface ManualBucketDialogActionsProps {
  form: ManualBucketDialogFormApi;
}

export function ManualBucketDialogActions({ form }: ManualBucketDialogActionsProps): ReactElement {
  return (
    <form.Subscribe selector={(state) => state.values.bucket}>
      {(bucket) => {
        const hasValidBucketName = Boolean(normalizeManualBucketName(bucket));
        return (
          <DialogFooter>
            <ButtonGroup aria-label="Save manual bucket options">
              <Button
                aria-label="Save manual bucket"
                disabled={!hasValidBucketName}
                onClick={() => void form.handleSubmit({ openAfterSave: false })}
                type="button"
                variant="outline"
              >
                <Check data-icon="inline-start" />
                Save
              </Button>
              <Button
                aria-label="Save and open manual bucket"
                disabled={!hasValidBucketName}
                type="submit"
                variant="outline"
              >
                <FolderOpen data-icon="inline-start" />
                Save and Open
              </Button>
            </ButtonGroup>
          </DialogFooter>
        );
      }}
    </form.Subscribe>
  );
}
