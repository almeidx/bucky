import { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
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
    <DialogHeader>
      <DialogTitle>{connection ? "Connection" : "New Connection"}</DialogTitle>
      <div className="flex items-center justify-between gap-2">
        <DialogDescription>
          {connection
            ? providerDisplayName(provider)
            : "Choose a provider template and review its defaults."}
        </DialogDescription>
        {connection && (
          <Badge variant={connectionStatusBadgeVariant(connection.status)}>
            {connection.status}
          </Badge>
        )}
      </div>
    </DialogHeader>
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
