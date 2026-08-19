import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel } from "../ui/sidebar.js";
import { SidebarConnectionList } from "./SidebarConnectionList.js";
import { buildSidebarConnectionSectionModel } from "./sidebarConnectionSectionModel.js";
import type { SidebarConnectionActions } from "./sidebarTypes.js";

interface SidebarConnectionSectionProps extends SidebarConnectionActions {
  activeConnection?: ConnectionMetadata;
  connections: readonly ConnectionMetadata[];
  switchingConnectionId?: ConnectionMetadata["id"];
  testingConnectionId?: ConnectionMetadata["id"];
}

export function SidebarConnectionSection({
  activeConnection,
  connections,
  switchingConnectionId,
  testingConnectionId,
  onEditConnection,
  onNewConnection,
  onSelectConnection,
}: SidebarConnectionSectionProps): ReactElement {
  const model = buildSidebarConnectionSectionModel({
    activeConnection,
    connections,
    switchingConnectionId,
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
