import { Edit3, Plus } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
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
          <span className="section-count">{model.countLabel}</span>
        </span>
        <div className="section-actions">
          {activeConnection && (
            <AppButton
              aria-label="Edit active connection"
              className="icon-button"
              onClick={() => onEditConnection(activeConnection)}
              title="Edit active connection"
            >
              <Edit3 />
            </AppButton>
          )}
          <AppButton
            aria-label="New connection"
            className="icon-button"
            onClick={onNewConnection}
            title="New connection"
          >
            <Plus />
          </AppButton>
        </div>
      </div>
      <SidebarConnectionList rows={model.rows} onSelectConnection={onSelectConnection} />
    </>
  );
}
