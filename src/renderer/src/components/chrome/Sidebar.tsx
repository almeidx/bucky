import { X } from "lucide-react";
import type { ReactElement } from "react";
import { useTestingConnectionId } from "../../state/appUiStore.js";
import { useBucketListNotice, useBuckets } from "../../state/bucketListStore.js";
import {
  useRendererActiveConnection,
  useRendererActiveTab,
  useRendererConnections,
} from "../../state/rendererSnapshotStore.js";
import { Button } from "../ui/button.js";
import { Separator } from "../ui/separator.js";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet.js";
import {
  Sidebar as SidebarSurface,
  SidebarContent,
  SidebarRail,
  useSidebar,
} from "../ui/sidebar.js";
import { SidebarBucketSection } from "./SidebarBucketSection.js";
import { SidebarConnectionSection } from "./SidebarConnectionSection.js";
import { SidebarRuntimeCapabilities } from "./SidebarRuntimeCapabilities.js";
import type { SidebarBucketActions, SidebarConnectionActions } from "./sidebarTypes.js";

export type SidebarProps = SidebarBucketActions &
  SidebarConnectionActions & {
    overlay?: boolean;
  };

export function Sidebar({
  onAddManualBucket,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
  onEditConnection,
  onNewConnection,
  onRefreshBuckets,
  onSelectConnection,
  overlay = false,
}: SidebarProps): ReactElement {
  const buckets = useBuckets();
  const bucketListNotice = useBucketListNotice();
  const activeConnection = useRendererActiveConnection();
  const activeTab = useRendererActiveTab();
  const connections = useRendererConnections();
  const testingConnectionId = useTestingConnectionId();
  const { open, setOpen } = useSidebar();

  const contents = (
    <>
      <SidebarContent>
        <SidebarConnectionSection
          activeConnection={activeConnection}
          connections={connections}
          testingConnectionId={testingConnectionId}
          onEditConnection={onEditConnection}
          onNewConnection={onNewConnection}
          onSelectConnection={(connectionId) => {
            onSelectConnection(connectionId);
            if (overlay) {
              setOpen(false);
            }
          }}
        />
        <SidebarBucketSection
          activeConnection={activeConnection}
          activeTab={activeTab}
          buckets={buckets}
          bucketListNotice={bucketListNotice}
          onAddManualBucket={onAddManualBucket}
          onBucketAuxClick={onBucketAuxClick}
          onBucketContextMenu={onBucketContextMenu}
          onChooseBucket={(bucket) => {
            onChooseBucket(bucket);
            if (overlay) {
              setOpen(false);
            }
          }}
          onRefreshBuckets={onRefreshBuckets}
        />
      </SidebarContent>
      <SidebarRuntimeCapabilities />
    </>
  );

  if (overlay) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          className="w-64! max-w-64! overflow-hidden p-0"
          finalFocus={() =>
            document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']") ?? false
          }
          showCloseButton={false}
          side="left"
        >
          <SheetHeader className="flex-row items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <SheetTitle>Navigation</SheetTitle>
              <SheetDescription className="sr-only">
                Browse connections and buckets.
              </SheetDescription>
            </div>
            <SheetClose
              render={
                <Button aria-label="Close navigation" size="icon" type="button" variant="ghost" />
              }
            >
              <X data-icon="inline-start" />
            </SheetClose>
          </SheetHeader>
          <Separator />
          <SidebarSurface
            className="sidebar min-h-0 w-full!"
            collapsible="none"
            data-workspace-sidebar-surface="overlay"
          >
            {contents}
          </SidebarSurface>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <SidebarSurface
      className="sidebar"
      collapsible="offcanvas"
      data-workspace-sidebar-surface="docked"
    >
      {contents}
      <SidebarRail />
    </SidebarSurface>
  );
}
