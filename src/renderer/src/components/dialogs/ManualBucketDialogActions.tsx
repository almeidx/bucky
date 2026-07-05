import type { ReactElement } from "react";
import { Check, FolderOpen } from "lucide-react";
import { AppButton } from "../ui/AppButton.js";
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
          <div className="dialog-actions">
            <AppButton
              aria-label="Save manual bucket"
              disabled={!hasValidBucketName}
              onClick={() => void form.handleSubmit({ openAfterSave: false })}
              type="button"
            >
              <Check />
              Save
            </AppButton>
            <AppButton
              aria-label="Save and open manual bucket"
              disabled={!hasValidBucketName}
              type="submit"
            >
              <FolderOpen />
              Save and Open
            </AppButton>
          </div>
        );
      }}
    </form.Subscribe>
  );
}
