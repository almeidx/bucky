import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { DialogFooter } from "../ui/dialog.js";
import {
  isValidRowCeilingDialogFormValues,
  type RowCeilingDialogFormApi,
} from "./useRowCeilingDialogForm.js";

interface RowCeilingDialogActionsProps {
  dialog: RowCeilingDialogState;
  form: RowCeilingDialogFormApi;
  onStop(): void;
}

export function RowCeilingDialogActions({
  dialog,
  form,
  onStop,
}: RowCeilingDialogActionsProps): ReactElement {
  return (
    <DialogFooter>
      <form.Subscribe
        selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
      >
        {([values, canSubmit, isSubmitting]) => (
          <>
            <Button
              aria-label={isSubmitting ? "Raising row soft ceiling" : "Raise row soft ceiling"}
              disabled={
                !canSubmit || isSubmitting || !isValidRowCeilingDialogFormValues(dialog, values)
              }
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Check data-icon="inline-start" />
              )}
              {isSubmitting ? "Raising ceiling" : "Raise ceiling"}
            </Button>
            <Button
              aria-label="Keep row soft ceiling"
              disabled={isSubmitting}
              onClick={onStop}
              type="button"
              variant="outline"
            >
              Stop
            </Button>
          </>
        )}
      </form.Subscribe>
    </DialogFooter>
  );
}
