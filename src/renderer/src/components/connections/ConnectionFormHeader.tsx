import { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { providerDisplayName } from "./connectionHelpers.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

interface ConnectionFormHeaderProps {
  connection?: ConnectionMetadata;
  provider: ConnectionFormValues["provider"];
}

export function ConnectionFormHeader({
  connection,
  provider,
}: ConnectionFormHeaderProps): ReactElement {
  return (
    <div className="connection-form-header">
      <div>
        <h2>{connection ? "Connection" : "New Connection"}</h2>
        <span>{providerDisplayName(provider)}</span>
      </div>
      {connection && (
        <Badge
          className={`connection-form-status ${connection.status}`}
          variant={connectionStatusBadgeVariant(connection.status)}
        >
          <span className={`status-dot ${connection.status}`} />
          {connection.status}
        </Badge>
      )}
    </div>
  );
}

function connectionStatusBadgeVariant(
  status: ConnectionMetadata["status"],
): "destructive" | "outline" | "secondary" {
  if (status === "error") {
    return "destructive";
  }

  if (status === "verified") {
    return "secondary";
  }

  return "outline";
}
