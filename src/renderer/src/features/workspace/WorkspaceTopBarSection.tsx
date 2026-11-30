import type { ReactElement } from "react";
import { Separator } from "../../components/ui/separator.js";
import { SidebarTrigger } from "../../components/ui/sidebar.js";
import { useRendererActiveTab, useRendererTabs } from "../../state/rendererSnapshotStore.js";
import { WorkspaceTabStrip } from "../tabs/WorkspaceTabStrip.js";
import { WorkspaceToolbar } from "./toolbar/WorkspaceToolbar.js";

export function WorkspaceTopBarSection(): ReactElement {
	const tab = useRendererActiveTab();
	const tabs = useRendererTabs();

	return (
		<div className="row-start-1">
			<header aria-label="Workspace controls" className="grid gap-2 px-3.5 py-2.5">
				<div className="flex min-w-0 items-center gap-2">
					<SidebarTrigger className="shrink-0" />
					<WorkspaceTabStrip activeTab={tab} tabs={tabs} />
				</div>
				<WorkspaceToolbar />
			</header>
			<Separator />
		</div>
	);
}
