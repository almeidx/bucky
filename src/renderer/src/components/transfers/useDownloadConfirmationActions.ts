import type { RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import {
	createDownloadConfirmationActions,
	type DownloadConfirmationActions,
	type DownloadConfirmationApi,
} from "./downloadConfirmationRunner.js";
import type { DownloadStaleGuards } from "./downloadStaleGuards.js";

export type { DownloadConfirmationActions, DownloadConfirmationApi };

interface DownloadConfirmationActionsOptions {
	api: DownloadConfirmationApi;
	latestDialog: () => DialogState;
	latestSnapshot: () => RendererSnapshot | undefined;
	applyDownloadPreferencesSnapshot: (next: RendererSnapshot) => void;
	staleGuards: DownloadStaleGuards;
	setDialog: (update: DialogStateUpdater) => void;
}

export function useDownloadConfirmationActions(
	options: DownloadConfirmationActionsOptions,
): DownloadConfirmationActions {
	return createDownloadConfirmationActions(options);
}
