import { Edit3, Plus } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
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
    <>
      <div className="section-title">
        <span className="section-heading">
          <span>Connections</span>
          <Badge variant="secondary">{model.countLabel}</Badge>
        </span>
        <div className="section-actions">
          {activeConnection && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    aria-label="Edit active connection"
                    onClick={() => onEditConnection(activeConnection)}
                    size="icon"
                    title="Edit active connection"
                    type="button"
                    variant="ghost"
                  />
                }
              >
                <Edit3 data-icon="inline-start" />
              </TooltipTrigger>
              <TooltipContent>Edit active connection</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label="New connection"
                  onClick={onNewConnection}
                  size="icon"
                  title="New connection"
                  type="button"
                  variant="ghost"
                />
              }
            >
              <Plus data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>New connection</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <SidebarConnectionList rows={model.rows} onSelectConnection={onSelectConnection} />
    </>
  );
}
