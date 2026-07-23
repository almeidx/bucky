import type { ReactElement } from "react";
import { cn } from "../../lib/utils.js";
import { Tabs, TabsContent } from "../ui/tabs.js";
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
  const activeTabContent = (
    <>
      <StatusWarningStack warnings={warnings.items} onDismiss={warnings.onDismiss} />

      <WorkspaceContentGrid
        actions={{ browser: actions.browser, inspector: actions.inspector }}
        browser={browser}
        inspector={inspector}
        inspectorOpen={layout.inspectorOpen}
        modalOverlayOpen={inspector.modalOverlayOpen}
        page={page}
        refs={refs}
        tab={tab}
        onToggleInspector={actions.topBar.onToggleInspector}
      />

      <WorkspaceTransferDrawer
        actions={{
          onToggleTransfers: actions.onToggleTransfers,
          transferActivity: actions.transferActivity,
        }}
        open={layout.transferDrawerOpen}
      />
    </>
  );

  return (
    <Tabs
      className="workspace"
      value={tab?.id ?? null}
      onValueChange={(value) => {
        const nextTab = tabs.find((item) => item.id === value);
        if (nextTab && nextTab.id !== tab?.id) {
          actions.topBar.onActivateTab(nextTab);
        }
      }}
    >
      <WorkspaceTopBarSection
        actions={actions.topBar}
        browser={browser}
        layout={layout}
        page={page}
        refs={refs}
        tab={tab}
        tabs={tabs}
      />

      {tab
        ? tabs.map((item) => (
            <TabsContent
              className={cn(item.id === tab.id && "contents")}
              keepMounted
              key={item.id}
              value={item.id}
            >
              {item.id === tab.id ? activeTabContent : null}
            </TabsContent>
          ))
        : activeTabContent}
    </Tabs>
  );
}
