import { HardDriveDownload } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { SidebarConnectionRowModel } from "./sidebarConnectionSectionModel.js";
import type { SidebarConnectionActions } from "./sidebarTypes.js";

interface SidebarConnectionListProps extends Pick<SidebarConnectionActions, "onSelectConnection"> {
  rows: SidebarConnectionRowModel[];
}

export function SidebarConnectionList({
  rows,
  onSelectConnection,
}: SidebarConnectionListProps): ReactElement {
  return (
    <div className="connection-list">
      {rows.map((connection) => (
        <Button
          aria-label={`Select connection ${connection.displayName}`}
          className={connection.active ? "connection active" : "connection"}
          key={connection.id}
          onClick={() => onSelectConnection(connection.id)}
          type="button"
          variant="outline"
        >
          <span className="provider-icon">
            <HardDriveDownload data-icon="inline-start" />
          </span>
          <span>
            <strong>{connection.displayName}</strong>
            <small>{connection.providerSummary}</small>
            <small className="connection-status-line">
              <span aria-hidden="true" className={`connection-status-dot ${connection.status}`}>
                ●
              </span>
              {connection.statusSummary}
            </small>
            {connection.errorDetail && (
              <small className="status-detail">{connection.errorDetail}</small>
            )}
          </span>
        </Button>
      ))}
    </div>
  );
}
