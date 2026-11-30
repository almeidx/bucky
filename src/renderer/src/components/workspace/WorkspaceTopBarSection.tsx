import type { ReactElement } from "react";
import { useRendererActiveTab, useRendererTabs } from "../../state/rendererSnapshotStore.js";
import { WorkspaceTabStrip } from "../chrome/WorkspaceTabStrip.js";
import { WorkspaceToolbar } from "../chrome/WorkspaceToolbar.js";
import { Separator } from "../ui/separator.js";
import { SidebarTrigger } from "../ui/sidebar.js";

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
