import { CircleAlert, CircleCheck, CircleHelp } from "lucide-react";
import type { ReactElement } from "react";
import type {
  ConnectionMetadata,
  ConnectionStatus,
  ValidationResult,
} from "../../../../shared/types.js";
import { formatTimestamp } from "../../formatters.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import { Spinner } from "../ui/spinner.js";
import { connectionStatusLabel } from "./connectionStatusPresentation.js";

interface ConnectionValidationResultProps {
  announceValidation?: boolean;
  connection?: ConnectionMetadata;
  testing: boolean;
  validation?: ValidationResult;
  validationRefreshError?: string;
}

export function ConnectionValidationResult({
  announceValidation = false,
  connection,
  testing,
  validation,
  validationRefreshError,
}: ConnectionValidationResultProps): ReactElement | null {
  if (!connection) {
    return null;
  }

  return (
    <div className="flex min-w-0 flex-col gap-2">
      {testing ? (
        <PendingConnectionValidationResult validation={validation} />
      ) : validation ? (
        <CompletedConnectionValidationResult
          announce={announceValidation}
          validation={validation}
        />
      ) : (
        <IdleConnectionValidationResult status={connection.status} />
      )}
      {validationRefreshError && (
        <ConnectionValidationRefreshError message={validationRefreshError} />
      )}
    </div>
  );
}

function IdleConnectionValidationResult({ status }: { status: ConnectionStatus }): ReactElement {
  return (
    <Alert role="note">
      <CircleHelp aria-hidden="true" />
      <AlertTitle>{connectionStatusLabel(status)}</AlertTitle>
      <AlertDescription>Tests saved settings; unsaved edits are excluded.</AlertDescription>
    </Alert>
  );
}

function PendingConnectionValidationResult({
  validation,
}: Pick<ConnectionValidationResultProps, "validation">): ReactElement {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The stock shadcn Alert renders a div.
    <Alert aria-atomic="true" aria-live="polite" role="status">
      <Spinner aria-hidden="true" />
      <AlertTitle>Testing saved connection</AlertTitle>
      {validation && (
        <AlertDescription className="sr-only">
          <span>
            Previous result: {validation.ok ? "Verified" : "Failed"} · Checked{" "}
            <time dateTime={validation.checkedAt}>{formatTimestamp(validation.checkedAt)} UTC</time>
          </span>
        </AlertDescription>
      )}
    </Alert>
  );
}

function CompletedConnectionValidationResult({
  announce,
  validation,
}: {
  announce: boolean;
  validation: ValidationResult;
}): ReactElement {
  const StatusIcon = validation.ok ? CircleCheck : CircleAlert;
  const role = announce ? (validation.ok ? "status" : "alert") : "group";
  const title = validation.ok
    ? "Connection verified"
    : (validation.error?.title ?? "Connection test failed");

  return (
    <Alert
      aria-atomic={announce ? "true" : undefined}
      aria-label={announce ? undefined : "Last connection test result"}
      aria-live={announce && validation.ok ? "polite" : undefined}
      role={role}
      variant={validation.ok ? "default" : "destructive"}
    >
      <StatusIcon aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col gap-1 break-words">
        <span>{validation.message}</span>
        {validation.error?.hint && <span>{validation.error.hint}</span>}
        <time dateTime={validation.checkedAt}>
          Saved settings checked {formatTimestamp(validation.checkedAt)} UTC
        </time>
      </AlertDescription>
    </Alert>
  );
}

function ConnectionValidationRefreshError({ message }: { message: string }): ReactElement {
  return (
    <Alert role="alert">
      <CircleAlert aria-hidden="true" />
      <AlertTitle>Workspace refresh failed</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col gap-1 break-words">
        <span>Test succeeded, but workspace data could not be refreshed.</span>
        <span>{message}</span>
      </AlertDescription>
    </Alert>
  );
}
