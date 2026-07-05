import type { ReactElement } from "react";
import { StatusWarningStack } from "../chrome/StatusWarningStack.js";
import { WorkspaceContentGrid } from "./WorkspaceContentGrid.js";
import { WorkspaceTopBarSection } from "./WorkspaceTopBarSection.js";
import { WorkspaceTransferDrawer } from "./WorkspaceTransferDrawer.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

export type { WorkspaceProps } from "./workspaceTypes.js";

export function Workspace({
  actions,
  browser,
  inspector,
  layout,
  page,
  refs,
  tab,
  tabs,
  warnings,
}: WorkspaceProps): ReactElement {
  return (
    <section className="workspace">
      <WorkspaceTopBarSection
        actions={actions.topBar}
        browser={browser}
        layout={layout}
        page={page}
        refs={refs}
        tab={tab}
        tabs={tabs}
      />

      <StatusWarningStack warnings={warnings.items} onDismiss={warnings.onDismiss} />

      <WorkspaceContentGrid
        actions={{ browser: actions.browser, inspector: actions.inspector }}
        browser={browser}
        inspector={inspector}
        inspectorOpen={layout.inspectorOpen}
        page={page}
        refs={refs}
        tab={tab}
      />

      <WorkspaceTransferDrawer
        actions={{
          onToggleTransfers: actions.onToggleTransfers,
          transferActivity: actions.transferActivity,
        }}
        open={layout.transferDrawerOpen}
      />
    </section>
  );
}
