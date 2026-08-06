import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { DialogFormFooter } from "./DialogFormFooter.js";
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
    <DialogFormFooter>
      <form.Subscribe
        selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
      >
        {([values, canSubmit, isSubmitting]) => (
          <>
            <Button disabled={isSubmitting} onClick={onStop} type="button" variant="outline">
              Stop
            </Button>
            <Button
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
          </>
        )}
      </form.Subscribe>
    </DialogFormFooter>
  );
}
