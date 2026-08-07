import type { ComponentProps, ReactElement } from "react";
import { useStatusWarnings } from "../chrome/useStatusWarnings.js";
import { useCommandPaletteOpen } from "../../state/commandPaletteStore.js";
import { useDialogState } from "../../state/dialogStore.js";
import { useInspectorDetails, useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import { useObjectPageState } from "../../state/objectPageStore.js";
import {
  useLoadAllRequest,
  useObjectDetailsRequest,
  usePageListRequest,
  usePreviewRequest,
} from "../../state/requestLifecycleStore.js";
import {
  useRendererActiveTab,
  useRendererDiagnosticsOpen,
  useRendererImportAvailable,
  useRendererSnapshot,
  useRendererTabs,
  useRendererWorkspaceLayout,
} from "../../state/rendererSnapshotStore.js";
import { useBrowserViewModel } from "../browser/shell/useBrowserViewModel.js";
import { FirstRunWorkspace } from "../workspace/FirstRunWorkspace.js";
import { Workspace } from "../workspace/Workspace.js";

type WorkspaceProps = ComponentProps<typeof Workspace>;
export type AppWorkspaceProps = Omit<
  WorkspaceProps,
  "browser" | "inspector" | "layout" | "page" | "tab" | "tabs" | "warnings"
> & {
  firstRunActions: {
    onCreateConnection(): void;
    onImportConnections(): void | Promise<void>;
  };
  warnings: Pick<WorkspaceProps["warnings"], "onDismiss">;
};

export function AppWorkspace({
  firstRunActions,
  warnings,
  ...props
}: AppWorkspaceProps): ReactElement {
  const activeTab = useRendererActiveTab();
  const commandPaletteOpen = useCommandPaletteOpen();
  const dialog = useDialogState();
  const diagnosticsOpen = useRendererDiagnosticsOpen();
  const inspectorDetails = useInspectorDetails();
  const objectPreviewOpen = useObjectPreviewOpen();
  const layout = useRendererWorkspaceLayout();
  const loadAllRequest = useLoadAllRequest();
  const objectDetailsRequest = useObjectDetailsRequest();
  const page = useObjectPageState();
  const pageListRequest = usePageListRequest();
  const previewRequest = usePreviewRequest();
  const rendererSnapshot = useRendererSnapshot();
  const importAvailable = useRendererImportAvailable();
  const statusWarnings = useStatusWarnings();
  const tabs = useRendererTabs();
  const browser = useBrowserViewModel();

  if (
    rendererSnapshot &&
    rendererSnapshot.config.connections.length === 0 &&
    !activeTab?.connectionId
  ) {
    return (
      <FirstRunWorkspace
        importAvailable={importAvailable}
        status={page.status}
        {...firstRunActions}
      />
    );
  }

  return (
    <Workspace
      {...props}
      browser={{ ...browser, loadAllRequest, pageListRequest }}
      inspector={{
        details: inspectorDetails,
        modalOverlayOpen:
          commandPaletteOpen ||
          diagnosticsOpen ||
          dialog.kind !== "none" ||
          objectPreviewOpen ||
          Boolean(previewRequest),
        previewPending: Boolean(previewRequest),
        request: objectDetailsRequest,
      }}
      layout={layout}
      page={page}
      tab={activeTab}
      tabs={tabs}
      warnings={{ items: statusWarnings, onDismiss: warnings.onDismiss }}
    />
  );
}
