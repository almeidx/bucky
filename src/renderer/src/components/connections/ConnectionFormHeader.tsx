import { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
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
      <DialogTitle>{connection ? "Edit Connection" : "New Connection"}</DialogTitle>
      <DialogDescription className="sr-only">
        {connection ? providerDisplayName(provider) : "Configure a storage connection."}
      </DialogDescription>
    </DialogHeader>
  );
}
