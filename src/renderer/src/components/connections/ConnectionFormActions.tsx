import { ReactElement } from "react";
import { Check, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "#components/ui/button";
import { DialogFooter } from "#components/ui/dialog";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Spinner } from "../ui/spinner.js";

interface ConnectionFormActionsProps {
  connection?: ConnectionMetadata;
  testing: boolean;
  onRemove(connection: ConnectionMetadata): void;
  onTest(): Promise<void>;
}

export function ConnectionFormActions({
  connection,
  testing,
  onRemove,
  onTest,
}: ConnectionFormActionsProps): ReactElement {
  return (
    <DialogFooter>
      {connection && (
        <Button
          aria-label={testing ? "Testing connection" : "Test connection"}
          className="mr-auto"
          disabled={testing}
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
          onClick={() => onRemove(connection)}
          type="button"
          variant="destructive"
        >
          <Trash2 data-icon="inline-start" />
          Remove
        </Button>
      )}
      <Button aria-label="Save connection" type="submit">
        <Check data-icon="inline-start" />
        Save
      </Button>
    </DialogFooter>
  );
}
