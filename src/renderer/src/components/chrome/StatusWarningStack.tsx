import { ShieldAlert, X } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";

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
        <div className="warning-strip" key={warning.key}>
          <ShieldAlert />
          <span>{warning.message}</span>
          <AppButton
            aria-label={`Dismiss warning: ${warning.message}`}
            className="icon-button subtle warning-dismiss"
            onClick={() => onDismiss(warning.key)}
            title="Dismiss warning"
          >
            <X />
          </AppButton>
        </div>
      ))}
    </div>
  );
}
