import type { ComponentProps, ReactElement } from "react";
import { useDraggingUpload } from "../../state/appUiStore.js";
import { Sidebar } from "../chrome/Sidebar.js";
import { AppContextMenuLayer } from "../menus/AppContextMenuLayer.js";
import { UploadDropHint } from "../transfers/UploadDropHint.js";
import { SidebarInset, SidebarProvider } from "../ui/sidebar.js";
import { AppOverlayLayer } from "./AppOverlayLayer.js";
import { AppWorkspace } from "./AppWorkspace.js";
import { useResponsiveAppSidebar } from "./useResponsiveAppSidebar.js";

interface AppShellProps {
  overlays: ComponentProps<typeof AppOverlayLayer>;
  sidebar: Omit<ComponentProps<typeof Sidebar>, "overlay">;
  uploadHandlers: Pick<ComponentProps<"main">, "onDragLeave" | "onDragOver" | "onDrop">;
  workspace: ComponentProps<typeof AppWorkspace>;
}

export function AppShell({
  overlays,
  sidebar,
  uploadHandlers,
  workspace,
}: AppShellProps): ReactElement {
  const draggingUpload = useDraggingUpload();
  const sidebarLayout = useResponsiveAppSidebar();

  return (
    <AppContextMenuLayer {...overlays.contextMenus}>
      <SidebarProvider
        className="app-shell"
        open={sidebarLayout.open}
        onOpenChange={sidebarLayout.onOpenChange}
        {...uploadHandlers}
      >
        <UploadDropHint visible={draggingUpload} />
        <Sidebar {...sidebar} overlay={sidebarLayout.overlay} />
        <SidebarInset className="min-h-0 min-w-0">
          <AppWorkspace {...workspace} />
        </SidebarInset>
        <AppOverlayLayer {...overlays} />
      </SidebarProvider>
    </AppContextMenuLayer>
  );
}
