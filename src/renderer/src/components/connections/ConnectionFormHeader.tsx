import { ReactElement } from "react";
import type {
  ConnectionMetadata,
  ConnectionStatus,
  ValidationResult,
} from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Spinner } from "../ui/spinner.js";
import { providerDisplayName } from "./connectionHelpers.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import {
  connectionStatusBadgeVariant,
  connectionStatusLabel,
} from "./connectionStatusPresentation.js";

interface ConnectionFormHeaderProps {
  connection?: ConnectionMetadata;
  provider: ConnectionFormValues["provider"];
  testing: boolean;
  validation?: ValidationResult;
}

export function ConnectionFormHeader({
  connection,
  provider,
  testing,
  validation,
}: ConnectionFormHeaderProps): ReactElement {
  const status = dialogConnectionStatus(connection, testing, validation);
  return (
    <DialogHeader>
      <DialogTitle>{connection ? "Connection" : "New Connection"}</DialogTitle>
      <div className="flex items-center justify-between gap-2">
        <DialogDescription>
          {connection
            ? providerDisplayName(provider)
            : "Choose a provider template and review its defaults."}
        </DialogDescription>
        {connection && status && (
          <Badge variant={connectionStatusBadgeVariant(status)}>
            {status === "loading" && <Spinner aria-hidden="true" data-icon="inline-start" />}
            {connectionStatusLabel(status)}
          </Badge>
        )}
      </div>
    </DialogHeader>
  );
}

function dialogConnectionStatus(
  connection: ConnectionMetadata | undefined,
  testing: boolean,
  validation: ValidationResult | undefined,
): ConnectionStatus | undefined {
  if (!connection) {
    return undefined;
  }
  if (testing) {
    return "loading";
  }
  if (validation) {
    return validation.ok ? "verified" : "error";
  }
  return connection.status;
}
