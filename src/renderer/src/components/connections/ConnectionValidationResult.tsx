import { ReactElement } from "react";
import { CircleAlert, CircleCheck } from "lucide-react";
import type { ConnectionMetadata, ValidationResult } from "../../../../shared/types.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";

interface ConnectionValidationResultProps {
  connection?: ConnectionMetadata;
  validation?: ValidationResult;
}

export function ConnectionValidationResult({
  connection,
  validation,
}: ConnectionValidationResultProps): ReactElement | null {
  if (!connection || !validation) {
    return null;
  }

  const StatusIcon = validation.ok ? CircleCheck : CircleAlert;

  return (
    <Alert
      role={validation.ok ? "status" : "alert"}
      variant={validation.ok ? "default" : "destructive"}
    >
      <StatusIcon aria-hidden="true" />
      <AlertTitle>{validation.ok ? "Verified" : "Error"}</AlertTitle>
      <AlertDescription>
        {validation.message} · {validation.checkedAt}
      </AlertDescription>
    </Alert>
  );
}
