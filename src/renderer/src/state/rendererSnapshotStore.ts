import { useSelector } from "@tanstack/react-store";
import type { AppState, BrowseTabState, ConnectionMetadata, RendererSnapshot, TabId } from "../../../shared/types.js";
import { sessionStore } from "./appSession.js";

export interface RendererSnapshotState {
	snapshot?: RendererSnapshot;
}

export type RendererSnapshotUpdater =
	| RendererSnapshot
	| undefined
	| ((current: RendererSnapshot | undefined) => RendererSnapshot | undefined);

export const INITIAL_RENDERER_SNAPSHOT_STATE: RendererSnapshotState = {};

export const rendererSnapshotStore = sessionStore(INITIAL_RENDERER_SNAPSHOT_STATE, (store) => ({
	resetRendererSnapshot(): void {
		store.setState(() => INITIAL_RENDERER_SNAPSHOT_STATE);
	},
	setRendererSnapshot(update: RendererSnapshotUpdater): void {
		store.setState((state) => {
			const snapshot = typeof update === "function" ? update(state.snapshot) : update;
			if (snapshot === state.snapshot) {
				return state;
			}
			return snapshot === undefined ? INITIAL_RENDERER_SNAPSHOT_STATE : { snapshot };
		});
	},
}));

export function resetRendererSnapshot(): void {
	rendererSnapshotStore.actions.resetRendererSnapshot();
}

export function setRendererSnapshot(update: RendererSnapshotUpdater): void {
	rendererSnapshotStore.actions.setRendererSnapshot(update);
}

/** Replaces the whole config while keeping the latest state, transfers and diagnostics. */
export function applyConfigSnapshot(next: RendererSnapshot): void {
	mergeSnapshotConfig(next, (_current, incoming) => incoming);
}

export function applyRowSoftCeilingSnapshot(next: RendererSnapshot): void {
	mergeSnapshotConfig(next, (current, incoming) => ({ ...current, rowSoftCeiling: incoming.rowSoftCeiling }));
}

export function applyVerboseLoggingSnapshot(next: RendererSnapshot): void {
	mergeSnapshotConfig(next, (current, incoming) => ({ ...current, verboseLogging: incoming.verboseLogging }));
}

export function applyDownloadPreferencesSnapshot(next: RendererSnapshot): void {
	mergeSnapshotConfig(next, (current, incoming) => {
		const merged = { ...current, alwaysAskDownloadDirectory: incoming.alwaysAskDownloadDirectory };
		if (incoming.defaultDownloadDirectory === undefined) {
			delete merged.defaultDownloadDirectory;
		} else {
			merged.defaultDownloadDirectory = incoming.defaultDownloadDirectory;
		}
		return merged;
	});
}

type SnapshotConfig = RendererSnapshot["config"];

function mergeSnapshotConfig(
	next: RendererSnapshot,
	merge: (current: SnapshotConfig, incoming: SnapshotConfig) => SnapshotConfig,
): void {
	setRendererSnapshot((latest) => (latest ? { ...latest, config: merge(latest.config, next.config) } : latest));
}

export function applyLayoutState(state: AppState): void {
	setRendererSnapshot((latest) => (latest ? { ...latest, state: { ...latest.state, layout: state.layout } } : latest));
}

export function applyTabState(state: AppState): void {
	setRendererSnapshot((latest) => (latest ? { ...latest, state } : latest));
}

// Call-time readers for code that runs in event handlers and effects rather
// than during render. Subscribing there would re-render the caller for state it
// only reads when something happens, and a render-time value can be stale by
// the time the handler runs.
export function getRendererSnapshot(): RendererSnapshot | undefined {
	return rendererSnapshotStore.state.snapshot;
}

export function getRendererActiveTab(): BrowseTabState | undefined {
	return activeTabFromSnapshot(rendererSnapshotStore.state.snapshot);
}

export function useRendererSnapshotState(): RendererSnapshotState {
	return useSelector(rendererSnapshotStore);
}

export function useRendererSnapshot(): RendererSnapshot | undefined {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot);
}

const EMPTY_RENDERER_CONNECTIONS: RendererSnapshot["config"]["connections"] = [];
const EMPTY_TABS: RendererSnapshot["state"]["tabs"] = [];

export function useRendererConnections(): RendererSnapshot["config"]["connections"] {
	return useSelector(
		rendererSnapshotStore,
		(state) => state.snapshot?.config.connections ?? EMPTY_RENDERER_CONNECTIONS,
	);
}

export function useRendererActiveTab(): BrowseTabState | undefined {
	return useSelector(rendererSnapshotStore, (state) => activeTabFromSnapshot(state.snapshot));
}

export function getRendererActiveConnection(): ConnectionMetadata | undefined {
	const snapshot = rendererSnapshotStore.state.snapshot;
	const activeTab = activeTabFromSnapshot(snapshot);
	return snapshot?.config.connections.find((connection) => connection.id === activeTab?.connectionId);
}

export function useRendererActiveConnection(): ConnectionMetadata | undefined {
	return useSelector(rendererSnapshotStore, (state) => {
		const activeTab = activeTabFromSnapshot(state.snapshot);
		return state.snapshot?.config.connections.find((connection) => connection.id === activeTab?.connectionId);
	});
}

export function useRendererActiveTabId(): TabId | undefined {
	return useSelector(rendererSnapshotStore, (state) => activeTabFromSnapshot(state.snapshot)?.id);
}

// The first-run surface replaces the workspace entirely, so this collapses the
// whole decision to one boolean: nothing below re-renders while an unrelated
// part of the snapshot changes.
export function useRendererFirstRun(): boolean {
	return useSelector(rendererSnapshotStore, (state) => {
		const snapshot = state.snapshot;
		if (!snapshot || snapshot.config.connections.length > 0) {
			return false;
		}
		return !activeTabFromSnapshot(snapshot)?.connectionId;
	});
}

export function useRendererTabs(): RendererSnapshot["state"]["tabs"] {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.tabs ?? EMPTY_TABS);
}

function activeTabFromSnapshot(snapshot: RendererSnapshot | undefined): BrowseTabState | undefined {
	return snapshot?.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
}

const EMPTY_CAPABILITY_WARNINGS: RendererSnapshot["capabilities"]["warnings"] = [];

export function useRendererCapabilityWarnings(): RendererSnapshot["capabilities"]["warnings"] {
	return useSelector(
		rendererSnapshotStore,
		(state) => state.snapshot?.capabilities.warnings ?? EMPTY_CAPABILITY_WARNINGS,
	);
}

export function useRendererDesktopIntegration(): RendererSnapshot["capabilities"]["desktopIntegration"] | undefined {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.capabilities.desktopIntegration);
}

export function useRendererKeyringAvailable(): RendererSnapshot["capabilities"]["keyringAvailable"] | undefined {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.capabilities.keyringAvailable);
}

export function isRendererImportAvailable(): boolean {
	const capabilities = rendererSnapshotStore.state.snapshot?.capabilities;
	return Boolean(capabilities?.importAwsReadable) || Boolean(capabilities?.importRcloneReadable);
}

export function useRendererImportAvailable(): boolean {
	return useSelector(
		rendererSnapshotStore,
		(state) =>
			Boolean(state.snapshot?.capabilities.importAwsReadable) ||
			Boolean(state.snapshot?.capabilities.importRcloneReadable),
	);
}

export function useRendererImportAwsReadable(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.capabilities.importAwsReadable ?? false);
}

export function useRendererImportRcloneReadable(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.capabilities.importRcloneReadable ?? false);
}

export function getRendererLayout(): RendererSnapshot["state"]["layout"] | undefined {
	return rendererSnapshotStore.state.snapshot?.state.layout;
}

export function getRendererConnections(): RendererSnapshot["config"]["connections"] {
	return rendererSnapshotStore.state.snapshot?.config.connections ?? EMPTY_RENDERER_CONNECTIONS;
}

export function useRendererSnapshotReady(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot !== undefined);
}

export function useRendererLayout(): RendererSnapshot["state"]["layout"] | undefined {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.layout);
}

export function getRendererRowSoftCeiling(): RendererSnapshot["config"]["rowSoftCeiling"] | undefined {
	return rendererSnapshotStore.state.snapshot?.config.rowSoftCeiling;
}

export function useRendererRowSoftCeiling(): RendererSnapshot["config"]["rowSoftCeiling"] | undefined {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.config.rowSoftCeiling);
}

export function useRendererInspectorOpen(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.layout.inspectorOpen ?? false);
}

export function useRendererTransferDrawerOpen(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.layout.transferDrawerOpen ?? false);
}

const EMPTY_DIAGNOSTICS: RendererSnapshot["diagnostics"] = [];

export function useRendererDiagnostics(): RendererSnapshot["diagnostics"] {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.diagnostics ?? EMPTY_DIAGNOSTICS);
}

export function useRendererDiagnosticsOpen(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.state.layout.diagnosticsOpen ?? false);
}

export function useRendererVerboseLogging(): boolean {
	return useSelector(rendererSnapshotStore, (state) => state.snapshot?.config.verboseLogging ?? false);
}
