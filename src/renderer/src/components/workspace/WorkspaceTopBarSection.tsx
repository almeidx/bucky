import type { ReactElement } from "react";
import { useObjectPageState } from "../../state/objectPageStore.js";
import {
	useRendererActiveTab,
	useRendererInspectorOpen,
	useRendererTabs,
	useRendererTransferDrawerOpen,
} from "../../state/rendererSnapshotStore.js";
import { usePageListRequest } from "../../state/requestLifecycleStore.js";
import { WorkspaceTabStrip } from "../chrome/WorkspaceTabStrip.js";
import { WorkspaceToolbar } from "../chrome/WorkspaceToolbar.js";
import { Separator } from "../ui/separator.js";
import { SidebarTrigger } from "../ui/sidebar.js";

export function WorkspaceTopBarSection(): ReactElement {
	const inspectorOpen = useRendererInspectorOpen();
	const page = useObjectPageState();
	const pageListRequest = usePageListRequest();
	const tab = useRendererActiveTab();
	const tabs = useRendererTabs();
	const transferDrawerOpen = useRendererTransferDrawerOpen();

	return (
		<div className="row-start-1">
			<header aria-label="Workspace controls" className="grid gap-2 px-3.5 py-2.5">
				<div className="flex min-w-0 items-center gap-2">
					<SidebarTrigger className="shrink-0" />
					<WorkspaceTabStrip activeTab={tab} tabs={tabs} />
				</div>
				<WorkspaceToolbar
					activeTab={tab}
					inspectorOpen={inspectorOpen}
					page={page}
					pageListRequest={pageListRequest}
					transferDrawerOpen={transferDrawerOpen}
				/>
			</header>
			<Separator />
		</div>
	);
}
