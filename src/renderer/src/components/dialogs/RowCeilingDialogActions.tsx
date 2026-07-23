import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Button } from "#components/ui/button";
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
      <form.Subscribe selector={(state) => state.values}>
        {(values) => (
          <Button
            aria-label="Raise row soft ceiling"
            disabled={!isValidRowCeilingDialogFormValues(dialog, values)}
            type="submit"
            variant="outline"
          >
            <Check data-icon="inline-start" />
            Raise ceiling
          </Button>
        )}
      </form.Subscribe>
      <Button aria-label="Keep row soft ceiling" onClick={onStop} type="button" variant="outline">
        Stop
      </Button>
    </DialogFooter>
  );
}
