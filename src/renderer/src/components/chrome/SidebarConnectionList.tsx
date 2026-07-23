import { Edit3, HardDriveDownload } from "lucide-react";
import type { ReactElement } from "react";
import {
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "#components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import type { SidebarConnectionRowModel } from "./sidebarConnectionSectionModel.js";
import type { SidebarConnectionActions } from "./sidebarTypes.js";

interface SidebarConnectionListProps extends Pick<SidebarConnectionActions, "onSelectConnection"> {
  onEditActiveConnection?: () => void;
  rows: SidebarConnectionRowModel[];
}

export function SidebarConnectionList({
  onEditActiveConnection,
  rows,
  onSelectConnection,
}: SidebarConnectionListProps): ReactElement {
  return (
    <SidebarMenu>
      {rows.map((connection) => (
        <SidebarMenuItem key={connection.id}>
          <SidebarMenuButton
            aria-current={connection.active ? "page" : undefined}
            aria-label={`Select connection ${connection.displayName}`}
            isActive={connection.active}
            onClick={() => onSelectConnection(connection.id)}
            size="lg"
            type="button"
          >
            <HardDriveDownload />
            <span className="flex min-w-0 flex-1 flex-col items-start">
              <span className="w-full truncate">{connection.displayName}</span>
              <span className="w-full truncate">
                {[connection.providerSummary, connection.statusSummary, connection.errorDetail]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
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
      ))}
    </SidebarMenu>
  );
}
