import type { ReactElement } from "react";
import { useTestingConnectionId } from "../../state/appUiStore.js";
import { useBucketListNotice, useBuckets } from "../../state/bucketListStore.js";
import {
  useRendererActiveConnection,
  useRendererActiveTab,
  useRendererConnections,
} from "../../state/rendererSnapshotStore.js";
import { Sidebar as SidebarSurface, SidebarContent, SidebarRail } from "../ui/sidebar.js";
import { SidebarBucketSection } from "./SidebarBucketSection.js";
import { SidebarConnectionSection } from "./SidebarConnectionSection.js";
import { SidebarRuntimeCapabilities } from "./SidebarRuntimeCapabilities.js";
import type { SidebarBucketActions, SidebarConnectionActions } from "./sidebarTypes.js";

export type SidebarProps = SidebarBucketActions & SidebarConnectionActions;

export function Sidebar({
  onAddManualBucket,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
  onEditConnection,
  onNewConnection,
  onRefreshBuckets,
  onSelectConnection,
}: SidebarProps): ReactElement {
  const buckets = useBuckets();
  const bucketListNotice = useBucketListNotice();
  const activeConnection = useRendererActiveConnection();
  const activeTab = useRendererActiveTab();
  const connections = useRendererConnections();
  const testingConnectionId = useTestingConnectionId();

  return (
    <SidebarSurface className="sidebar" collapsible="offcanvas">
      <SidebarContent>
        <SidebarConnectionSection
          activeConnection={activeConnection}
          connections={connections}
          testingConnectionId={testingConnectionId}
          onEditConnection={onEditConnection}
          onNewConnection={onNewConnection}
          onSelectConnection={onSelectConnection}
        />
        <SidebarBucketSection
          activeConnection={activeConnection}
          activeTab={activeTab}
          buckets={buckets}
          bucketListNotice={bucketListNotice}
          onAddManualBucket={onAddManualBucket}
          onBucketAuxClick={onBucketAuxClick}
          onBucketContextMenu={onBucketContextMenu}
          onChooseBucket={onChooseBucket}
          onRefreshBuckets={onRefreshBuckets}
        />
      </SidebarContent>
      <SidebarRuntimeCapabilities />
      <SidebarRail />
    </SidebarSurface>
  );
}
