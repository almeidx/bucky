import { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { providerDisplayName } from "./connectionHelpers.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

interface ConnectionFormHeaderProps {
  connection?: ConnectionMetadata;
  hasUnsavedChanges: boolean;
  provider: ConnectionFormValues["provider"];
}

export function ConnectionFormHeader({
  connection,
  hasUnsavedChanges,
  provider,
}: ConnectionFormHeaderProps): ReactElement {
  return (
    <DialogHeader>
      <div className="flex items-center justify-between gap-3">
        <DialogTitle>{connection ? "Edit Connection" : "New Connection"}</DialogTitle>
        {connection && (
          <span aria-atomic="true" aria-live="polite">
            <Badge variant={hasUnsavedChanges ? "secondary" : "outline"}>
              {hasUnsavedChanges ? "Unsaved edits" : "Saved settings"}
            </Badge>
          </span>
        )}
      </div>
      <DialogDescription className="sr-only">
        {connection
          ? `Editing saved ${providerDisplayName(provider)} settings. Blank credential fields keep the stored secret.`
          : "Configure a storage connection."}
      </DialogDescription>
    </DialogHeader>
  );
}
