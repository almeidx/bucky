import type { ReactElement } from "react";
import { Tabs, TabsContent } from "../../components/ui/tabs.js";
import { cn } from "../../lib/utils.js";
import { useRendererActiveTabId, useRendererTabs } from "../../state/rendererSnapshotStore.js";
import { activateTabFromStrip } from "../tabs/tabLifecycle.js";
import { StatusWarningStack, useStatusWarnings } from "./StatusWarningStack.js";
import { WorkspaceContentGrid } from "./WorkspaceContentGrid.js";
import { WorkspaceTopBarSection } from "./WorkspaceTopBarSection.js";
import { WorkspaceTransferDrawer } from "./WorkspaceTransferDrawer.js";

export function Workspace(): ReactElement {
	const activeTabId = useRendererActiveTabId();
	const tabs = useRendererTabs();
	const activeTabContent = (
		<>
			<WorkspaceStatusWarnings />

			<WorkspaceContentGrid />

			<WorkspaceTransferDrawer />
		</>
	);

	return (
		<Tabs
			className="workspace"
			value={activeTabId ?? null}
			onValueChange={(value) => {
				const nextTab = tabs.find((item) => item.id === value);
				if (nextTab && nextTab.id !== activeTabId) {
					activateTabFromStrip(nextTab);
				}
			}}
		>
			<WorkspaceTopBarSection />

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
function WorkspaceStatusWarnings(): ReactElement | undefined {
	const warnings = useStatusWarnings();

	return <StatusWarningStack warnings={warnings} />;
}
