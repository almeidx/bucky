import { ReactElement } from "react";
import type { ConnectionMetadata, ValidationResult } from "../../../../shared/types.js";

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
  return (
    <div className={validation.ok ? "validation-result success" : "validation-result error"}>
      <span className={`status-dot ${validation.ok ? "verified" : "error"}`} />
      <strong>{validation.ok ? "Verified" : "Error"}</strong>
      <span>{validation.message}</span>
      <small>{validation.checkedAt}</small>
    </div>
  );
}
