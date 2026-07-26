import { CircleAlert, CircleCheck } from "lucide-react";
import { useLayoutEffect, useRef, type ReactElement } from "react";
import type { ConnectionMetadata, ValidationResult } from "../../../../shared/types.js";
import { formatTimestamp } from "../../formatters.js";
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

  return <CompletedConnectionValidationResult validation={validation} />;
}

function CompletedConnectionValidationResult({
  validation,
}: Required<Pick<ConnectionValidationResultProps, "validation">>): ReactElement {
  const alertRef = useRef<HTMLDivElement>(null);
  const StatusIcon = validation.ok ? CircleCheck : CircleAlert;

  useLayoutEffect(() => {
    const alert = alertRef.current;
    if (alert && typeof alert.scrollIntoView === "function") {
      alert.scrollIntoView({ block: "nearest" });
    }
  }, [validation]);

  return (
    <Alert
      ref={alertRef}
      role={validation.ok ? "status" : "alert"}
      variant={validation.ok ? "default" : "destructive"}
    >
      <StatusIcon aria-hidden="true" />
      <AlertTitle>{validation.ok ? "Verified" : "Error"}</AlertTitle>
      <AlertDescription>
        {validation.message} · Checked {formatTimestamp(validation.checkedAt)}
      </AlertDescription>
    </Alert>
  );
}
