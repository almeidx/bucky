import { useCallback, useRef, useSyncExternalStore } from "react";
import { type CommandFacts, type CommandId, commandLabel, COMMANDS } from "../../../../../shared/commands.js";
import { parentPrefixFor } from "../../../../../shared/modelPathHelpers.js";
import type { BrowseTabState } from "../../../../../shared/types.js";
import { commandFacts, currentCommandContext } from "../../../app/commandContext.js";
import { objectPageStore } from "../../../state/objectPageStore.js";
import { rendererSnapshotStore } from "../../../state/rendererSnapshotStore.js";
import { type PageListRequestState, requestLifecycleStore } from "../../../state/requestLifecycleStore.js";

// The toolbar's projection of the command catalogue: which commands it offers,
// plus what only it shows (where a navigation button leads, a refresh in flight).

export interface WorkspaceToolbarModel {
	backButton: WorkspaceToolbarButtonModel;
	diagnosticsButton: WorkspaceToolbarButtonModel;
	filterText: string;
	forwardButton: WorkspaceToolbarButtonModel;
	inspectorButton: WorkspaceToolbarToggleButtonModel;
	newFolderButton: WorkspaceToolbarButtonModel;
	newTextFileButton: WorkspaceToolbarButtonModel;
	pathContextKey?: BrowseTabState["id"];
	pathValue: string;
	refreshButton: WorkspaceToolbarRefreshButtonModel;
	transferButton: WorkspaceToolbarToggleButtonModel;
	upButton: WorkspaceToolbarButtonModel;
	uploadButton: WorkspaceToolbarButtonModel;
}

interface WorkspaceToolbarButtonModel {
	ariaLabel: string;
	disabled: boolean;
	tooltip: string;
}

interface WorkspaceToolbarToggleButtonModel extends WorkspaceToolbarButtonModel {
	pressed: boolean;
}

export interface WorkspaceToolbarRefreshButtonModel extends WorkspaceToolbarButtonModel {
	busy: boolean;
	cancelable: boolean;
}

interface WorkspaceToolbarModelOptions {
	activeTab?: BrowseTabState;
	facts: CommandFacts;
	pageListRequest?: PageListRequestState;
}

const MAX_NAVIGATION_DESTINATION_LABEL_LENGTH = 64;

// The stores the command context and the page-list request are read from.
const MODEL_SOURCES = [rendererSnapshotStore, objectPageStore, requestLifecycleStore];

function subscribeToModelSources(onChange: () => void): () => void {
	const subscriptions = MODEL_SOURCES.map((store) => store.subscribe(onChange));
	return () => {
		for (const subscription of subscriptions) {
			subscription.unsubscribe();
		}
	};
}

/**
 * The toolbar model for the workspace as it is, subscribed: the caller
 * re-renders only when something the toolbar shows changes, not for every
 * change to the facts its commands are judged by.
 */
export function useWorkspaceToolbarModel(): WorkspaceToolbarModel {
	const shown = useRef<{ key: string; model: WorkspaceToolbarModel } | undefined>(undefined);
	const currentModel = useCallback((): WorkspaceToolbarModel => {
		const context = currentCommandContext();
		const model = buildWorkspaceToolbarModel({
			activeTab: context.tab,
			facts: commandFacts(context),
			pageListRequest: requestLifecycleStore.state.pageListRequest,
		});
		const key = JSON.stringify(model);
		if (shown.current?.key !== key) {
			shown.current = { key, model };
		}
		return shown.current.model;
	}, []);
	return useSyncExternalStore(subscribeToModelSources, currentModel);
}

function buildWorkspaceToolbarModel({
	activeTab,
	facts,
	pageListRequest,
}: WorkspaceToolbarModelOptions): WorkspaceToolbarModel {
	const refreshRequest = pageListRequest?.kind === "refresh" ? pageListRequest : undefined;
	const refreshCanceling = Boolean(refreshRequest?.canceling);
	const refreshCancelable = Boolean(refreshRequest && !refreshRequest.allowRefreshSupersession && !refreshCanceling);
	const refresh = commandButton("refresh", facts);
	const refreshLabel = refreshCanceling
		? "Canceling refresh"
		: refreshCancelable
			? "Cancel refresh"
			: refresh.ariaLabel;

	return {
		backButton: historyButton("back", facts, activeTab),
		diagnosticsButton: commandButton("open-diagnostics", facts),
		filterText: activeTab?.filterText ?? "",
		forwardButton: historyButton("forward", facts, activeTab),
		inspectorButton: { ...commandButton("toggle-inspector", facts), pressed: facts.inspectorOpen },
		newFolderButton: commandButton("new-folder", facts),
		newTextFileButton: commandButton("new-text-file", facts),
		pathContextKey: activeTab?.id,
		pathValue: activeTab?.prefix ?? "",
		refreshButton: {
			ariaLabel: refreshLabel,
			busy: Boolean(refreshRequest),
			cancelable: refreshCancelable,
			disabled: refresh.disabled || refreshCanceling,
			tooltip: refreshLabel,
		},
		transferButton: { ...commandButton("toggle-transfers", facts), pressed: facts.transferDrawerOpen },
		upButton: { ...commandButton("up", facts), tooltip: upNavigationTooltip(activeTab) },
		uploadButton: commandButton("upload", facts),
	};
}

function commandButton(command: CommandId, facts: CommandFacts): WorkspaceToolbarButtonModel {
	const { applies, toolbarEnables } = COMMANDS[command];
	const label = commandLabel(command, facts, "toolbar");
	return { ariaLabel: label, disabled: !((toolbarEnables ?? applies)?.(facts) ?? true), tooltip: label };
}

function historyButton(
	direction: "back" | "forward",
	facts: CommandFacts,
	activeTab: BrowseTabState | undefined,
): WorkspaceToolbarButtonModel {
	const button = commandButton(direction, facts);
	const history = direction === "back" ? activeTab?.historyBack : activeTab?.historyForward;
	const destination = button.disabled ? undefined : history?.at(-1);
	return {
		...button,
		tooltip: destination
			? `${button.ariaLabel} to ${navigationDestinationLabel(activeTab, destination.bucket, destination.prefix)}`
			: direction === "back"
				? "No previous location"
				: "No next location",
	};
}

function upNavigationTooltip(activeTab: BrowseTabState | undefined): string {
	if (!activeTab?.connectionId) {
		return "No location selected";
	}
	if (!activeTab.bucket) {
		return "Choose a bucket first";
	}
	if (!activeTab.prefix) {
		return "At bucket root";
	}
	return `Up to ${navigationDestinationLabel(activeTab, activeTab.bucket, parentPrefixFor(activeTab.prefix))}`;
}

function navigationDestinationLabel(
	activeTab: BrowseTabState | undefined,
	bucket: string | undefined,
	prefix: string,
): string {
	let label: string;
	if (bucket && bucket !== activeTab?.bucket) {
		label = `s3://${bucket}/${prefix}`;
	} else {
		label = prefix || "bucket root";
	}
	if (label.length <= MAX_NAVIGATION_DESTINATION_LABEL_LENGTH) {
		return label;
	}
	const tailLength = Math.floor(MAX_NAVIGATION_DESTINATION_LABEL_LENGTH / 2);
	const headLength = MAX_NAVIGATION_DESTINATION_LABEL_LENGTH - tailLength - 1;
	return `${label.slice(0, headLength)}…${label.slice(-tailLength)}`;
}
