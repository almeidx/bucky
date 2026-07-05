import type { ComponentProps, ReactElement } from "react";
import { useDraggingUpload } from "../../state/appUiStore.js";
import { Sidebar } from "../chrome/Sidebar.js";
import { UploadDropHint } from "../transfers/UploadDropHint.js";
import { AppOverlayLayer } from "./AppOverlayLayer.js";
import { AppWorkspace } from "./AppWorkspace.js";

interface AppShellProps {
  overlays: ComponentProps<typeof AppOverlayLayer>;
  sidebar: ComponentProps<typeof Sidebar>;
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

  return (
    <main
      className={draggingUpload ? "app-shell upload-dragging" : "app-shell"}
      {...uploadHandlers}
    >
      <UploadDropHint visible={draggingUpload} />
      <Sidebar {...sidebar} />
      <AppWorkspace {...workspace} />
      <AppOverlayLayer {...overlays} />
    </main>
  );
}
