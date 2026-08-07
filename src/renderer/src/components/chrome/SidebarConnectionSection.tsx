import { Plus } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
} from "../ui/sidebar.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { SidebarConnectionList } from "./SidebarConnectionList.js";
import { buildSidebarConnectionSectionModel } from "./sidebarConnectionSectionModel.js";
import type { SidebarConnectionActions } from "./sidebarTypes.js";

interface SidebarConnectionSectionProps extends SidebarConnectionActions {
  activeConnection?: ConnectionMetadata;
  connections: readonly ConnectionMetadata[];
  testingConnectionId?: ConnectionMetadata["id"];
}

export function SidebarConnectionSection({
  activeConnection,
  connections,
  testingConnectionId,
  onEditConnection,
  onNewConnection,
  onSelectConnection,
}: SidebarConnectionSectionProps): ReactElement {
  const model = buildSidebarConnectionSectionModel({
    activeConnection,
    connections,
    testingConnectionId,
  });

  return (
    <SidebarGroup>
      <SidebarGroupLabel className="gap-2">
        <span>Connections</span>
        <Badge aria-label={`Connection count: ${model.countLabel}`} variant="secondary">
          {model.countLabel}
        </Badge>
      </SidebarGroupLabel>
      {model.rows.length > 0 && (
        <Tooltip>
          <TooltipTrigger
            render={
              <SidebarGroupAction
                aria-label="New connection"
                onClick={onNewConnection}
                type="button"
              />
            }
          >
            <Plus />
          </TooltipTrigger>
          <TooltipContent>New connection</TooltipContent>
        </Tooltip>
      )}
      <SidebarGroupContent>
        <SidebarConnectionList
          rows={model.rows}
          onEditActiveConnection={
            activeConnection ? () => onEditConnection(activeConnection) : undefined
          }
          onNewConnection={onNewConnection}
          onSelectConnection={onSelectConnection}
        />
      </SidebarGroupContent>
    </SidebarGroup>
  );
}
