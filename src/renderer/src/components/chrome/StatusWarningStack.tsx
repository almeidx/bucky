import { Alert, AlertAction, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { ShieldAlert, X } from "lucide-react";
import type { ReactElement } from "react";

export interface StatusWarning {
  key: string;
  message: string;
}

interface StatusWarningStackProps {
  warnings: readonly StatusWarning[];
  onDismiss(key: string): void;
}

export function StatusWarningStack({
  warnings,
  onDismiss,
}: StatusWarningStackProps): ReactElement | undefined {
  if (warnings.length === 0) {
    return undefined;
  }
  return (
    <div className="warning-stack">
      {warnings.map((warning) => (
        <Alert className="warning-strip" key={warning.key} variant="destructive">
          <ShieldAlert />
          <AlertDescription>{warning.message}</AlertDescription>
          <AlertAction>
            <Button
              aria-label={`Dismiss warning: ${warning.message}`}
              className="warning-dismiss"
              onClick={() => onDismiss(warning.key)}
              size="icon-xs"
              title="Dismiss warning"
              type="button"
              variant="ghost"
            >
              <X data-icon="inline-start" />
            </Button>
          </AlertAction>
        </Alert>
      ))}
    </div>
  );
}
