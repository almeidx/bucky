import type { ReactElement } from "react";
import { cn } from "../../lib/utils.js";
import { useRendererActiveTabId, useRendererTabs } from "../../state/rendererSnapshotStore.js";
import { Tabs, TabsContent } from "../ui/tabs.js";
import { StatusWarningStack } from "../chrome/StatusWarningStack.js";
import { useStatusWarnings } from "../chrome/useStatusWarnings.js";
import { WorkspaceContentGrid } from "./WorkspaceContentGrid.js";
import { WorkspaceTopBarSection } from "./WorkspaceTopBarSection.js";
import { WorkspaceTransferDrawer } from "./WorkspaceTransferDrawer.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

export function Workspace({ actions, refs }: WorkspaceProps): ReactElement {
  const activeTabId = useRendererActiveTabId();
  const tabs = useRendererTabs();
  const activeTabContent = (
    <>
      <WorkspaceStatusWarnings onDismiss={actions.onDismissWarning} />

      <WorkspaceContentGrid
        actions={{ browser: actions.browser, inspector: actions.inspector }}
        refs={{ tableRef: refs.tableRef }}
      />

      <WorkspaceTransferDrawer
        actions={{
          onToggleTransfers: actions.onToggleTransfers,
          transferActivity: actions.transferActivity,
        }}
      />
    </>
  );

  return (
    <Tabs
      className="workspace"
      value={activeTabId ?? null}
      onValueChange={(value) => {
        const nextTab = tabs.find((item) => item.id === value);
        if (nextTab && nextTab.id !== activeTabId) {
          actions.topBar.onActivateTab(nextTab);
        }
      }}
    >
      <WorkspaceTopBarSection
        actions={actions.topBar}
        refs={{ filterInputRef: refs.filterInputRef, pathInputRef: refs.pathInputRef }}
      />

      {activeTabId
        ? tabs.map((item) => (
            <TabsContent
              className={cn(item.id === activeTabId && "contents")}
              keepMounted
              key={item.id}
              value={item.id}
            >
              {item.id === activeTabId ? activeTabContent : null}
            </TabsContent>
          ))
        : activeTabContent}
    </Tabs>
  );
}

// The warning stack stays presentational so it can be rendered from a fixed
// list in its own test; this adapter is the one place that binds it to the
// store, and it is the only thing that re-renders when a warning appears.
function WorkspaceStatusWarnings({
  onDismiss,
}: {
  onDismiss: WorkspaceProps["actions"]["onDismissWarning"];
}): ReactElement | undefined {
  const warnings = useStatusWarnings();

  return <StatusWarningStack warnings={warnings} onDismiss={onDismiss} />;
}
