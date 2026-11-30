import type { MouseEvent } from "react";
import type { BrowseTabState } from "../../../../shared/types.js";
import { jumpPath } from "../../app/direct-jump/directJump.js";
import { requestLoadAll } from "../../app/load-all/loadAll.js";
import { navigateHistory, navigateUp } from "../browser/navigation/browserNavigation.js";
import { requestUpload } from "../transfers/uploadActions.js";
import {
	activateTabFromStrip,
	closeTab,
	closeTabFromAuxClick,
	openNewTab,
	useActivatingTabId,
	useCreatingNewTab,
} from "./tabLifecycle.js";
import { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer } from "./workspaceLayout.js";
import { cancelLoadAll, refreshOrCancelRefresh, useDebouncedFilterText } from "./workspaceToolbarActions.js";

// TRANSITIONAL(untangle): remove with app/controller
export interface WorkspaceTopBarActionsOptions {
	openCreateObjectDialog: (kind: "folder" | "text-file") => void;
	updateFilterText: (filterText: string) => Promise<void>;
}

// TRANSITIONAL(untangle): remove with app/controller
export interface WorkspaceTopBarActions {
	activatingTabId?: BrowseTabState["id"];
	creatingNewTab: boolean;
	onActivateTab: (tab: BrowseTabState) => void;
	onCancelLoadAll: () => void;
	onCloseTab: (tab: BrowseTabState) => Promise<void>;
	onCloseTabAuxClick: (tab: BrowseTabState, event: MouseEvent) => void;
	onFilterTextChange: (value: string) => void;
	onNavigateHistory: (direction: "back" | "forward") => void;
	onNewFolder: () => void;
	onNewTextFile: () => void;
	onNavigateUp: () => void;
	onNewTab: () => void;
	onOpenDiagnostics: () => void;
	onPathSubmit: (value: string) => Promise<void>;
	onRefresh: () => void;
	onRequestLoadAll: (reason: "filter" | "manual" | "sort") => void;
	onToggleInspector: () => void;
	onToggleTransfers: () => void;
	onUpload: () => void;
}

// TRANSITIONAL(untangle): remove with app/controller
export function useWorkspaceTopBarActions({
	openCreateObjectDialog,
	updateFilterText,
}: WorkspaceTopBarActionsOptions): WorkspaceTopBarActions {
	return {
		activatingTabId: useActivatingTabId(),
		creatingNewTab: useCreatingNewTab(),
		onActivateTab: activateTabFromStrip,
		onCancelLoadAll: cancelLoadAll,
		onCloseTab: closeTab,
		onCloseTabAuxClick: closeTabFromAuxClick,
		onFilterTextChange: useDebouncedFilterText(updateFilterText),
		onNavigateHistory: (direction) => void navigateHistory(direction),
		onNewFolder: () => openCreateObjectDialog("folder"),
		onNewTextFile: () => openCreateObjectDialog("text-file"),
		onNavigateUp: () => void navigateUp(),
		onNewTab: () => void openNewTab(),
		onOpenDiagnostics: () => void setDiagnosticsOpen(true),
		onPathSubmit: (value) => jumpPath(value, { feedbackTarget: "field" }),
		onRefresh: refreshOrCancelRefresh,
		onRequestLoadAll: requestLoadAll,
		onToggleInspector: () => void toggleInspector(),
		onToggleTransfers: () => void toggleTransferDrawer(),
		onUpload: () => void requestUpload(),
	};
}
