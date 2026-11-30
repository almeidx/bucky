import { useSelector } from "@tanstack/react-store";
import type { ConnectionId } from "../../../shared/types.js";
import { sessionStore, type Update, withField } from "./appSession.js";
import type { DialogSource } from "./dialogSources.js";

export interface FolderSizePrefixRequestState {
	batchId: number;
	key: string;
	requestId: number;
	rowId: string;
	source: DialogSource;
}

interface FolderSizeBatchRequestState {
	completedCount: number;
	prefixCount: number;
	requestId: number;
	source: DialogSource;
}

export interface LoadAllRequestState {
	requestId: string;
	loadedCount: number;
	canceling: boolean;
}

export interface PageListRequestState {
	requestId: string;
	kind: "refresh" | "prefetch";
	canceling: boolean;
	allowRefreshSupersession?: boolean;
}

interface PreviewRequestState {
	requestId: string;
	key: string;
	canceling: boolean;
}

export type DownloadAttemptPhase =
	| "checking-target"
	| "choosing-directory"
	| "choosing-file"
	| "saving-preferences"
	| "starting";

export interface DownloadAttemptState {
	requestId: number;
	phase: DownloadAttemptPhase;
}

interface ObjectDetailsRequestTarget {
	requestId: number;
	connectionId: ConnectionId;
	bucket: string;
	key: string;
}

export type ObjectDetailsRequestState = ObjectDetailsRequestTarget &
	(
		| {
				status: "loading";
		  }
		| {
				status: "error";
				message: string;
		  }
	);

interface RequestLifecycleState {
	downloadAttempt?: DownloadAttemptState;
	folderSizeBatchRequest?: FolderSizeBatchRequestState;
	folderSizePrefixRequests?: readonly FolderSizePrefixRequestState[];
	loadAllRequest?: LoadAllRequestState;
	objectDetailsRequest?: ObjectDetailsRequestState;
	pageListRequest?: PageListRequestState;
	previewRequest?: PreviewRequestState;
}

const INITIAL_REQUEST_LIFECYCLE_STATE: RequestLifecycleState = {};

export const requestLifecycleStore = sessionStore(INITIAL_REQUEST_LIFECYCLE_STATE, (store) => ({
	reset(): void {
		store.setState(() => INITIAL_REQUEST_LIFECYCLE_STATE);
	},
	setField<K extends keyof RequestLifecycleState>(key: K, update: Update<RequestLifecycleState[K]>): void {
		store.setState((state) => withField(state, key, update));
	},
}));

export function setFolderSizeBatchRequest(update: Update<FolderSizeBatchRequestState | undefined>): void {
	requestLifecycleStore.actions.setField("folderSizeBatchRequest", update);
}

export function setDownloadAttempt(update: Update<DownloadAttemptState | undefined>): void {
	requestLifecycleStore.actions.setField("downloadAttempt", update);
}

export function setFolderSizePrefixRequests(update: Update<readonly FolderSizePrefixRequestState[] | undefined>): void {
	requestLifecycleStore.actions.setField("folderSizePrefixRequests", update);
}

export function setLoadAllRequest(update: Update<LoadAllRequestState | undefined>): void {
	requestLifecycleStore.actions.setField("loadAllRequest", update);
}

export function setObjectDetailsRequest(update: Update<ObjectDetailsRequestState | undefined>): void {
	requestLifecycleStore.actions.setField("objectDetailsRequest", update);
}

export function setPageListRequest(update: Update<PageListRequestState | undefined>): void {
	requestLifecycleStore.actions.setField("pageListRequest", update);
}

export function setPreviewRequest(update: Update<PreviewRequestState | undefined>): void {
	requestLifecycleStore.actions.setField("previewRequest", update);
}

export function resetRequestLifecycle(): void {
	requestLifecycleStore.actions.reset();
}

export function getDownloadAttempt(): DownloadAttemptState | undefined {
	return requestLifecycleStore.state.downloadAttempt;
}

export function useDownloadAttempt(): DownloadAttemptState | undefined {
	return useSelector(requestLifecycleStore, (state) => state.downloadAttempt);
}

export function getFolderSizeBatchRequest(): FolderSizeBatchRequestState | undefined {
	return requestLifecycleStore.state.folderSizeBatchRequest;
}

export function getFolderSizePrefixRequests(): readonly FolderSizePrefixRequestState[] {
	return requestLifecycleStore.state.folderSizePrefixRequests ?? [];
}

export function useFolderSizeRequestLifecycle(): Pick<
	RequestLifecycleState,
	"folderSizeBatchRequest" | "folderSizePrefixRequests"
> {
	return useSelector(requestLifecycleStore, (state) => ({
		folderSizeBatchRequest: state.folderSizeBatchRequest,
		folderSizePrefixRequests: state.folderSizePrefixRequests,
	}));
}

export function useLoadAllRequest(): LoadAllRequestState | undefined {
	return useSelector(requestLifecycleStore, (state) => state.loadAllRequest);
}

export function getObjectDetailsRequest(): ObjectDetailsRequestState | undefined {
	return requestLifecycleStore.state.objectDetailsRequest;
}

export function useObjectDetailsRequest(): ObjectDetailsRequestState | undefined {
	return useSelector(requestLifecycleStore, (state) => state.objectDetailsRequest);
}

export function usePageListRequest(): PageListRequestState | undefined {
	return useSelector(requestLifecycleStore, (state) => state.pageListRequest);
}

export function usePreviewRequest(): PreviewRequestState | undefined {
	return useSelector(requestLifecycleStore, (state) => state.previewRequest);
}

export function isPreviewRequestOpen(): boolean {
	return Boolean(requestLifecycleStore.state.previewRequest);
}

export function usePreviewPending(): boolean {
	return useSelector(requestLifecycleStore, (state) => Boolean(state.previewRequest));
}
