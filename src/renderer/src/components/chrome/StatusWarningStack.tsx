import { Alert, AlertAction, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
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
        <Alert key={warning.key} variant="destructive">
          <ShieldAlert data-icon="inline-start" />
          <AlertDescription>{warning.message}</AlertDescription>
          <AlertAction>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label={`Dismiss warning: ${warning.message}`}
                    onClick={() => onDismiss(warning.key)}
                    size="icon-xs"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <X data-icon="inline-start" />
              </TooltipTrigger>
              <TooltipContent>Dismiss warning</TooltipContent>
            </Tooltip>
          </AlertAction>
        </Alert>
      ))}
    </div>
  );
}
