/* @vitest-environment happy-dom */
import { act, render, screen } from "@testing-library/react";
import { createElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";
import type { RendererSnapshot } from "../../../shared/types.js";
import { makeSnapshot, makeState } from "../test/appTestFixtures.js";
import { makeConnection, makeConnectionSnapshot, makeTab } from "../test/connectionSnapshotTestFixtures.js";
import { endAppSession } from "./appSession.js";
import {
	applyConfigSnapshot,
	applyDownloadPreferencesSnapshot,
	applyLayoutState,
	applyRowSoftCeilingSnapshot,
	applyTabState,
	applyVerboseLoggingSnapshot,
	getRendererActiveTab,
	getRendererSnapshot,
	INITIAL_RENDERER_SNAPSHOT_STATE,
	rendererSnapshotStore,
	resetRendererSnapshot,
	setRendererSnapshot,
	useRendererActiveConnection,
	useRendererActiveTab,
	useRendererActiveTabId,
	useRendererCapabilityWarnings,
	useRendererConnections,
	useRendererFirstRun,
	useRendererImportAvailable,
	useRendererInspectorOpen,
	useRendererLayout,
	useRendererTransferDrawerOpen,
} from "./rendererSnapshotStore.js";

function snapshotWithConfig(patch: Partial<RendererSnapshot["config"]>): RendererSnapshot {
	const snapshot = makeSnapshot(makeState());
	return { ...snapshot, config: { ...snapshot.config, ...patch } };
}

describe("rendererSnapshotStore", () => {
	describe("snapshot access", () => {
		it("reads back a snapshot it applied without waiting for a re-render", () => {
			const initial = makeSnapshot(makeState({ prefix: "initial/" }));
			const next = makeSnapshot(makeState({ prefix: "next/" }));

			setRendererSnapshot(initial);
			expect(getRendererSnapshot()).toBe(initial);
			expect(getRendererActiveTab()?.prefix).toBe("initial/");

			setRendererSnapshot(next);
			expect(getRendererSnapshot()).toBe(next);
			expect(getRendererActiveTab()?.prefix).toBe("next/");
		});

		it("returns undefined for the active tab without a matching active tab", () => {
			setRendererSnapshot(
				makeSnapshot({
					...makeState(),
					activeTabId: "missing-tab" as ReturnType<typeof makeState>["activeTabId"],
				}),
			);

			expect(getRendererActiveTab()).toBeUndefined();
		});
	});

	describe("config snapshot merging", () => {
		it("replaces full config snapshots while preserving latest non-config snapshot data", () => {
			const initial = snapshotWithConfig({ rowSoftCeiling: 1000, verboseLogging: false });
			const incoming = snapshotWithConfig({ rowSoftCeiling: 5000, verboseLogging: true });
			setRendererSnapshot(initial);

			applyConfigSnapshot(incoming);

			expect(getRendererSnapshot()).toEqual({ ...initial, config: incoming.config });
		});

		it("merges targeted config snapshots without replacing unrelated config fields", () => {
			const initial = snapshotWithConfig({
				alwaysAskDownloadDirectory: false,
				defaultDownloadDirectory: "/tmp/current",
				rowSoftCeiling: 1000,
				verboseLogging: false,
			});
			const incoming = snapshotWithConfig({
				alwaysAskDownloadDirectory: true,
				defaultDownloadDirectory: "/tmp/next",
				rowSoftCeiling: 5000,
				verboseLogging: true,
			});
			setRendererSnapshot(initial);

			applyRowSoftCeilingSnapshot(incoming);
			expect(getRendererSnapshot()?.config).toEqual({ ...initial.config, rowSoftCeiling: 5000 });

			applyVerboseLoggingSnapshot(incoming);
			expect(getRendererSnapshot()?.config).toEqual({
				...initial.config,
				rowSoftCeiling: 5000,
				verboseLogging: true,
			});

			applyDownloadPreferencesSnapshot(incoming);
			expect(getRendererSnapshot()?.config).toEqual({
				...initial.config,
				alwaysAskDownloadDirectory: true,
				defaultDownloadDirectory: "/tmp/next",
				rowSoftCeiling: 5000,
				verboseLogging: true,
			});
		});

		it("removes the default download directory when incoming preferences clear it", () => {
			const initial = snapshotWithConfig({
				alwaysAskDownloadDirectory: false,
				defaultDownloadDirectory: "/tmp/current",
			});
			const incoming = makeSnapshot(makeState());
			setRendererSnapshot(initial);

			applyDownloadPreferencesSnapshot(incoming);

			const expectedConfig = { ...initial.config };
			delete expectedConfig.defaultDownloadDirectory;
			expect(getRendererSnapshot()?.config).toEqual({
				...expectedConfig,
				alwaysAskDownloadDirectory: incoming.config.alwaysAskDownloadDirectory,
			});
		});
	});

	describe("state snapshot application", () => {
		it("applies only layout state from an incoming state", () => {
			const initial = makeSnapshot(makeState({ filterText: "before" }));
			const nextState = makeState({ filterText: "after" }, { inspectorOpen: false });
			setRendererSnapshot(initial);

			applyLayoutState(nextState);

			expect(getRendererSnapshot()).toEqual({
				...initial,
				state: { ...initial.state, layout: nextState.layout },
			});
		});

		it("applies full tab state", () => {
			const initial = makeSnapshot(makeState({ filterText: "before" }));
			const nextState = makeState({ filterText: "after" }, { inspectorOpen: false });
			setRendererSnapshot(initial);

			applyTabState(nextState);

			expect(getRendererSnapshot()).toEqual({ ...initial, state: nextState });
		});
	});

	describe("write guards", () => {
		it("does not apply config or state snapshots before any snapshot is available", () => {
			applyConfigSnapshot(snapshotWithConfig({ rowSoftCeiling: 5000 }));
			applyRowSoftCeilingSnapshot(snapshotWithConfig({ rowSoftCeiling: 5000 }));
			applyVerboseLoggingSnapshot(snapshotWithConfig({ verboseLogging: true }));
			applyLayoutState(makeState({}, { inspectorOpen: false }));
			applyTabState(makeState({ filterText: "after" }));

			expect(getRendererSnapshot()).toBeUndefined();
		});

		it("drops every snapshot write after the app session ended", () => {
			const initial = makeSnapshot(makeState());
			setRendererSnapshot(initial);
			endAppSession();

			setRendererSnapshot(makeSnapshot(makeState({ prefix: "next/" })));
			applyLayoutState(makeState({}, { inspectorOpen: false }));
			applyConfigSnapshot({ ...initial, config: { ...initial.config, rowSoftCeiling: 5000 } });

			expect(getRendererSnapshot()).toBeUndefined();
		});
	});
});

const snapshotConnection = makeConnection();
const snapshotTab = makeTab(snapshotConnection.id);
const snapshot = makeConnectionSnapshot(snapshotConnection, snapshotTab);

describe("rendererSnapshotStore state", () => {
	it("preserves the current state object for no-op functional updates", () => {
		setRendererSnapshot(snapshot);
		const previous = rendererSnapshotStore.state;

		setRendererSnapshot((current) => current);

		expect(rendererSnapshotStore.state).toBe(previous);
	});

	it("updates and resets the renderer snapshot", () => {
		setRendererSnapshot(snapshot);

		expect(rendererSnapshotStore.state).toEqual({ snapshot });

		resetRendererSnapshot();

		expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
	});

	it("returns to the initial state when a functional update clears the snapshot", () => {
		setRendererSnapshot(snapshot);

		setRendererSnapshot(() => undefined);

		expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
	});
});

describe("rendererSnapshotStore selectors", () => {
	it("returns stable chrome-action defaults before the renderer snapshot is ready", () => {
		render(createElement(SnapshotSelectorProbe));

		expect(readProbe()).toEqual({
			activeConnectionName: null,
			activeTabBucket: null,
			activeTabId: null,
			capabilityWarnings: [],
			connectionCount: 0,
			firstRun: false,
			importAvailable: false,
			inspectorOpen: false,
			layout: undefined,
			transferDrawerOpen: false,
		});
	});

	it("selects chrome-action values from the renderer snapshot", () => {
		setRendererSnapshot({
			...snapshot,
			capabilities: {
				...snapshot.capabilities,
				importAwsReadable: false,
				importRcloneReadable: true,
				warnings: [{ kind: "runtime", message: "Desktop integration fallback active." }],
			},
			state: {
				...snapshot.state,
				layout: {
					...snapshot.state.layout,
					diagnosticsOpen: true,
					inspectorOpen: false,
					transferDrawerOpen: true,
				},
			},
		});

		render(createElement(SnapshotSelectorProbe));

		expect(readProbe()).toEqual({
			activeConnectionName: "AWS",
			activeTabBucket: "demo-bucket",
			activeTabId: snapshotTab.id,
			capabilityWarnings: [{ kind: "runtime", message: "Desktop integration fallback active." }],
			connectionCount: 1,
			firstRun: false,
			importAvailable: true,
			inspectorOpen: false,
			layout: {
				diagnosticsOpen: true,
				inspectorOpen: false,
				transferDrawerOpen: true,
			},
			transferDrawerOpen: true,
		});
	});

	it("reports first run only once an empty snapshot has an unbound active tab", () => {
		const emptyConfig = { ...snapshot.config, connections: [] };
		setRendererSnapshot({ ...snapshot, config: emptyConfig });

		render(createElement(SnapshotSelectorProbe));

		expect((readProbe() as { firstRun: boolean }).firstRun).toBe(false);

		act(() =>
			setRendererSnapshot({
				...snapshot,
				config: emptyConfig,
				state: {
					...snapshot.state,
					tabs: [{ ...snapshotTab, bucket: undefined, connectionId: undefined }],
				},
			}),
		);

		expect((readProbe() as { firstRun: boolean }).firstRun).toBe(true);
	});
});

function SnapshotSelectorProbe(): ReactElement {
	const activeConnection = useRendererActiveConnection();
	const activeTab = useRendererActiveTab();
	const activeTabId = useRendererActiveTabId();
	const capabilityWarnings = useRendererCapabilityWarnings();
	const connections = useRendererConnections();
	const firstRun = useRendererFirstRun();
	const importAvailable = useRendererImportAvailable();
	const inspectorOpen = useRendererInspectorOpen();
	const layout = useRendererLayout();
	const transferDrawerOpen = useRendererTransferDrawerOpen();
	return createElement(
		"output",
		{ "data-testid": "snapshot-selectors" },
		JSON.stringify({
			activeConnectionName: activeConnection?.displayName ?? null,
			activeTabBucket: activeTab?.bucket ?? null,
			activeTabId: activeTabId ?? null,
			capabilityWarnings,
			connectionCount: connections.length,
			firstRun,
			importAvailable,
			inspectorOpen,
			layout,
			transferDrawerOpen,
		}),
	);
}

function readProbe(): unknown {
	return JSON.parse(screen.getByTestId("snapshot-selectors").textContent ?? "{}");
}
