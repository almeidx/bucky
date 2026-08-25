import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Button } from "#components/ui/button";
import { DialogClose } from "#components/ui/dialog";
import { Spinner } from "#components/ui/spinner";
import { DialogFormFooter } from "./DialogFormFooter.js";
import {
  isValidRowCeilingDialogFormValues,
  type RowCeilingDialogFormApi,
} from "./useRowCeilingDialogForm.js";

interface RowCeilingDialogActionsProps {
  dialog: RowCeilingDialogState;
  form: RowCeilingDialogFormApi;
}

export function RowCeilingDialogActions({
  dialog,
  form,
}: RowCeilingDialogActionsProps): ReactElement {
  return (
    <DialogFormFooter>
      <form.Subscribe
        selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
      >
        {([values, canSubmit, isSubmitting]) => (
          <>
            <DialogClose
              disabled={isSubmitting}
              render={<Button disabled={isSubmitting} type="button" variant="outline" />}
            >
              Keep current limit
            </DialogClose>
            <Button
              aria-label={isSubmitting ? "Saving row limit" : undefined}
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
              {isSubmitting ? "Saving limit" : "Increase limit"}
            </Button>
          </>
        )}
      </form.Subscribe>
    </DialogFormFooter>
  );
}
