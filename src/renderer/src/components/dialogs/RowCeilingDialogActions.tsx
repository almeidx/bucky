import { Check } from "lucide-react";
import type { ReactElement } from "react";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { AppButton } from "../ui/AppButton.js";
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
    <>
      <form.Subscribe selector={(state) => state.values}>
        {(values) => (
          <AppButton
            aria-label="Raise row soft ceiling"
            disabled={!isValidRowCeilingDialogFormValues(dialog, values)}
            type="submit"
          >
            <Check />
            Raise ceiling
          </AppButton>
        )}
      </form.Subscribe>
      <AppButton aria-label="Keep row soft ceiling" onClick={onStop} type="button">
        Stop
      </AppButton>
    </>
  );
}
