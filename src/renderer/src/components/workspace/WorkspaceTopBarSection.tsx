import type { ReactElement } from "react";
import { usePageListRequest } from "../../state/requestLifecycleStore.js";
import { WorkspaceTopBar } from "../chrome/WorkspaceTopBar.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceTopBarSectionProps {
  actions: WorkspaceProps["actions"]["topBar"];
  layout: WorkspaceProps["layout"];
  page: WorkspaceProps["page"];
  refs: Pick<WorkspaceProps["refs"], "filterInputRef" | "pathInputRef">;
  tab: WorkspaceProps["tab"];
  tabs: WorkspaceProps["tabs"];
}

export function WorkspaceTopBarSection({
  actions,
  layout,
  page,
  refs,
  tab,
  tabs,
}: WorkspaceTopBarSectionProps): ReactElement {
  const pageListRequest = usePageListRequest();

  return (
    <WorkspaceTopBar
      activeTab={tab}
      filterInputRef={refs.filterInputRef}
      inspectorOpen={layout.inspectorOpen}
      page={page}
      pageListRequest={pageListRequest}
      pathInputRef={refs.pathInputRef}
      tabs={tabs}
      transferDrawerOpen={layout.transferDrawerOpen}
      {...actions}
    />
  );
}
