import { ReactElement } from "react";
import { Check, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "#components/ui/button";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Spinner } from "../ui/spinner.js";
import { DialogFormCancelButton } from "../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../dialogs/DialogFormFooter.js";

interface ConnectionFormActionsProps {
  canSubmit: boolean;
  connection?: ConnectionMetadata;
  isSubmitting: boolean;
  testing: boolean;
  onRemove(connection: ConnectionMetadata): void;
  onTest(): Promise<void>;
}

export function ConnectionFormActions({
  canSubmit,
  connection,
  isSubmitting,
  testing,
  onRemove,
  onTest,
}: ConnectionFormActionsProps): ReactElement {
  return (
    <DialogFormFooter>
      <DialogFormCancelButton disabled={testing || isSubmitting} />
      {connection && (
        <Button
          aria-label={testing ? "Testing connection" : "Test connection"}
          className="mr-auto"
          disabled={testing || isSubmitting}
          onClick={() => void onTest()}
          type="button"
          variant="outline"
        >
          {testing ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <RefreshCw aria-hidden="true" data-icon="inline-start" />
          )}
          {testing ? "Testing" : "Test"}
        </Button>
      )}
      {connection && (
        <Button
          aria-label="Remove connection"
          disabled={testing || isSubmitting}
          onClick={() => onRemove(connection)}
          type="button"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          Remove
        </Button>
      )}
      <Button
        aria-label={isSubmitting ? "Saving connection" : "Save connection"}
        disabled={!canSubmit || testing || isSubmitting}
        type="submit"
      >
        {isSubmitting ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
        {isSubmitting ? "Saving" : "Save"}
      </Button>
    </DialogFormFooter>
  );
}
