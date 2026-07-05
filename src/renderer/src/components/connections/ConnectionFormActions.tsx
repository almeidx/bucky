import { ReactElement } from "react";
import { Check, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";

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
    <div className="dialog-actions connection-actions">
      {connection && (
        <AppButton
          aria-label="Test connection"
          className="mr-auto"
          disabled={testing}
          icon={testing ? <Loader2 className="spin" /> : <RefreshCw />}
          onClick={() => void onTest()}
          type="button"
        >
          {testing ? "Testing" : "Test"}
        </AppButton>
      )}
      {connection && (
        <AppButton
          aria-label="Remove connection"
          icon={<Trash2 />}
          onClick={() => onRemove(connection)}
          type="button"
          variant="danger"
        >
          Remove
        </AppButton>
      )}
      <AppButton aria-label="Save connection" icon={<Check />} type="submit" variant="primary">
        Save
      </AppButton>
    </div>
  );
}
