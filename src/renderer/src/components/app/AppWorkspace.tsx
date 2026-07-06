import type { ComponentProps, ReactElement } from "react";
import { useStatusWarnings } from "../chrome/useStatusWarnings.js";
import { useInspectorDetails } from "../../state/objectDetailsStore.js";
import { useObjectPageState } from "../../state/objectPageStore.js";
import {
  useLoadAllRequest,
  usePageListRequest,
  usePreviewRequest,
} from "../../state/requestLifecycleStore.js";
import {
  useRendererActiveTab,
  useRendererTabs,
  useRendererWorkspaceLayout,
} from "../../state/rendererSnapshotStore.js";
import { useBrowserViewModel } from "../browser/shell/useBrowserViewModel.js";
import { Workspace } from "../workspace/Workspace.js";

type WorkspaceProps = ComponentProps<typeof Workspace>;
export type AppWorkspaceProps = Omit<
  WorkspaceProps,
  "browser" | "inspector" | "layout" | "page" | "tab" | "tabs" | "warnings"
> & {
  warnings: Pick<WorkspaceProps["warnings"], "onDismiss">;
};

export function AppWorkspace({ warnings, ...props }: AppWorkspaceProps): ReactElement {
  const activeTab = useRendererActiveTab();
  const inspectorDetails = useInspectorDetails();
  const layout = useRendererWorkspaceLayout();
  const loadAllRequest = useLoadAllRequest();
  const page = useObjectPageState();
  const pageListRequest = usePageListRequest();
  const previewRequest = usePreviewRequest();
  const statusWarnings = useStatusWarnings();
  const tabs = useRendererTabs();
  const browser = useBrowserViewModel();

  return (
    <Workspace
      {...props}
      browser={{ ...browser, loadAllRequest, pageListRequest }}
      inspector={{ details: inspectorDetails, previewPending: Boolean(previewRequest) }}
      layout={layout}
      page={page}
      tab={activeTab}
      tabs={tabs}
      warnings={{ items: statusWarnings, onDismiss: warnings.onDismiss }}
    />
  );
}
