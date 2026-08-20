import type { ReactElement } from "react";
import { useObjectPageState } from "../../state/objectPageStore.js";
import {
  useRendererActiveTab,
  useRendererInspectorOpen,
  useRendererTabs,
  useRendererTransferDrawerOpen,
} from "../../state/rendererSnapshotStore.js";
import { usePageListRequest } from "../../state/requestLifecycleStore.js";
import { WorkspaceTopBar } from "../chrome/WorkspaceTopBar.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceTopBarSectionProps {
  actions: WorkspaceProps["actions"]["topBar"];
  refs: Pick<WorkspaceProps["refs"], "filterInputRef" | "pathInputRef">;
}

export function WorkspaceTopBarSection({
  actions,
  refs,
}: WorkspaceTopBarSectionProps): ReactElement {
  const inspectorOpen = useRendererInspectorOpen();
  const page = useObjectPageState();
  const pageListRequest = usePageListRequest();
  const tab = useRendererActiveTab();
  const tabs = useRendererTabs();
  const transferDrawerOpen = useRendererTransferDrawerOpen();

  return (
    <WorkspaceTopBar
      activeTab={tab}
      filterInputRef={refs.filterInputRef}
      inspectorOpen={inspectorOpen}
      page={page}
      pageListRequest={pageListRequest}
      pathInputRef={refs.pathInputRef}
      tabs={tabs}
      transferDrawerOpen={transferDrawerOpen}
      {...actions}
    />
  );
}
