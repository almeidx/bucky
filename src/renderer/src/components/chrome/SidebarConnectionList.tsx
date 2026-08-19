import { Edit3, HardDriveDownload, Plus } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "#components/ui/badge";
import {
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "#components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import {
  connectionStatusBadgeVariant,
  connectionStatusLabel,
} from "../connections/connectionStatusPresentation.js";
import { Spinner } from "../ui/spinner.js";
import type { SidebarConnectionRowModel } from "./sidebarConnectionSectionModel.js";
import { buildSidebarRowDescriptionModel } from "./sidebarRowDescriptionModel.js";
import type { SidebarConnectionActions } from "./sidebarTypes.js";

interface SidebarConnectionListProps extends Pick<
  SidebarConnectionActions,
  "onNewConnection" | "onSelectConnection"
> {
  onEditActiveConnection?: () => void;
  rows: SidebarConnectionRowModel[];
}

export function SidebarConnectionList({
  onEditActiveConnection,
  onNewConnection,
  rows,
  onSelectConnection,
}: SidebarConnectionListProps): ReactElement {
  return (
    <SidebarMenu aria-label="Connections">
      <SidebarMenuItem>
        <SidebarMenuButton
          aria-label="New connection"
          data-connection-dialog-opener="sidebar"
          onClick={onNewConnection}
          size={rows.length === 0 ? "lg" : "default"}
          tooltip="New connection"
          type="button"
          variant="outline"
        >
          <Plus />
          <span>New connection</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
      {rows.map((connection) => {
        const description = buildSidebarRowDescriptionModel("connection", connection.id, [
          connection.providerSummary,
          connection.credentialSummary,
          connection.errorDetail,
        ]);
        const statusBadge = (
          <Badge
            aria-live={connection.switching ? "polite" : undefined}
            id={description.statusId}
            role={connection.switching ? "status" : undefined}
            variant={
              connection.switching ? "secondary" : connectionStatusBadgeVariant(connection.status)
            }
          >
            {(connection.switching || connection.status === "loading") && (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            )}
            {connection.switching ? "Switching" : connectionStatusLabel(connection.status)}
          </Badge>
        );
        return (
          <SidebarMenuItem key={connection.id}>
            <SidebarMenuButton
              aria-busy={connection.switching || connection.status === "loading"}
              aria-current={connection.active ? "page" : undefined}
              aria-describedby={description.ariaDescribedBy}
              aria-disabled={connection.switching || undefined}
              aria-label={`Select connection ${connection.displayName}`}
              data-connection-id={connection.id}
              data-connection-display-name={connection.displayName}
              isActive={connection.active}
              onClick={() => {
                if (!connection.switching) {
                  onSelectConnection(connection.id);
                }
              }}
              size={connection.errorDetail ? "lg" : "default"}
              type="button"
            >
              <HardDriveDownload />
              {connection.errorDetail ? (
                <span className="flex min-w-0 flex-1 flex-col items-start">
                  <span className="w-full truncate">{connection.displayName}</span>
                  <span className="flex w-full min-w-0 items-center gap-1">
                    {description.summary && (
                      <span className="min-w-0 flex-1 truncate" id={description.summary.id}>
                        {description.summary.text}
                      </span>
                    )}
                    {statusBadge}
                  </span>
                </span>
              ) : (
                <>
                  <span className="min-w-0 flex-1 truncate">
                    {connection.displayName}
                    <span aria-hidden="true"> · {connection.providerSummary}</span>
                  </span>
                  {description.summary && (
                    <span className="sr-only" id={description.summary.id}>
                      {description.summary.text}
                    </span>
                  )}
                  {statusBadge}
                </>
              )}
            </SidebarMenuButton>
            {connection.active && onEditActiveConnection && (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <SidebarMenuAction
                      aria-label="Edit active connection"
                      onClick={onEditActiveConnection}
                      type="button"
                    />
                  }
                >
                  <Edit3 />
                </TooltipTrigger>
                <TooltipContent>Edit active connection</TooltipContent>
              </Tooltip>
            )}
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}
