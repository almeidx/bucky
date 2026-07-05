import { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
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
        <span className={`connection-form-status ${connection.status}`}>
          <span className={`status-dot ${connection.status}`} />
          {connection.status}
        </span>
      )}
    </div>
  );
}
