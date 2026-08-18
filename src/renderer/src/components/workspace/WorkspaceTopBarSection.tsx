import type { ReactElement } from "react";
import { WorkspaceTopBar } from "../chrome/WorkspaceTopBar.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

interface WorkspaceTopBarSectionProps {
  actions: WorkspaceProps["actions"]["topBar"];
  browser: Pick<WorkspaceProps["browser"], "pageListRequest" | "visibleRows">;
  layout: WorkspaceProps["layout"];
  page: WorkspaceProps["page"];
  refs: Pick<WorkspaceProps["refs"], "filterInputRef" | "pathInputRef">;
  tab: WorkspaceProps["tab"];
  tabs: WorkspaceProps["tabs"];
}

export function WorkspaceTopBarSection({
  actions,
  browser,
  layout,
  page,
  refs,
  tab,
  tabs,
}: WorkspaceTopBarSectionProps): ReactElement {
  return (
    <WorkspaceTopBar
      activeTab={tab}
      filterInputRef={refs.filterInputRef}
      inspectorOpen={layout.inspectorOpen}
      page={page}
      pageListRequest={browser.pageListRequest}
      pathInputRef={refs.pathInputRef}
      tabs={tabs}
      transferDrawerOpen={layout.transferDrawerOpen}
      visibleRowCount={browser.visibleRows.length}
      {...actions}
    />
  );
}
