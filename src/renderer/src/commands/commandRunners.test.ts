/* @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type {
	AppState,
	BrowseTabState,
	ConnectionId,
	NativeMenuCommand,
	ObjectRow,
	RendererSnapshot,
} from "../../../shared/types.js";
import { pathInputRef } from "../app/focusTargets.js";
import { isCommandPaletteOpen } from "../state/commandPaletteStore.js";
import { getDialogState, setDialog } from "../state/dialogStore.js";
import { setObjectPage } from "../state/objectPageStore.js";
import { getRendererActiveTab, setRendererSnapshot } from "../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../test/appTestFixtures.js";
import { installMockApi } from "../test/appTestRender.js";
import { runNativeMenuCommand } from "./nativeMenu.js";
import { runPaletteAction } from "./paletteActions.js";

type Expectation = (api: BuckyApi) => void;

const manifestRow: ObjectRow = {
	displayName: "manifest.json",
	id: "object:manifest.json",
	key: "manifest.json",
	type: "object",
};
const folderRow: ObjectRow = {
	displayName: "configs",
	id: "prefix:configs/",
	key: "configs/",
	type: "prefix",
};

let clipboardWrite: Mock<(text: string) => Promise<void>>;
let pathInput: HTMLInputElement;

beforeEach(() => {
	clipboardWrite = vi.fn<(text: string) => Promise<void>>(async () => undefined);
	Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
	pathInput = document.createElement("input");
	document.body.append(pathInput);
	pathInputRef.current = pathInput;
});

afterEach(() => {
	pathInputRef.current = null;
	document.body.replaceChildren();
});

interface WorkspaceOptions {
	layout?: Partial<AppState["layout"]>;
	rows?: ObjectRow[];
	selected?: ObjectRow[];
	snapshot?: (snapshot: RendererSnapshot) => void;
	tab?: Partial<BrowseTabState>;
}

/** Puts a loaded tab with a selection into the real stores, behind a mock preload api. */
function openWorkspace({
	layout,
	rows = [manifestRow, folderRow],
	selected = [manifestRow],
	snapshot: adjust,
	tab,
}: WorkspaceOptions = {}): BuckyApi {
	const snapshot = makeSnapshot(
		makeState(
			{
				loaded: true,
				prefix: "logs/",
				selectedKeys: selected.map((row) => row.key),
				selectedRowIds: selected.map((row) => row.id),
				...tab,
			},
			layout,
		),
	);
	snapshot.config.defaultDownloadDirectory = "/downloads";
	adjust?.(snapshot);
	const api = installMockApi(snapshot);
	setRendererSnapshot(snapshot);
	setObjectPage((page) => ({ ...page, rows }));
	return api;
}

function activeConnection(): RendererSnapshot["config"]["connections"][number] {
	return makeSnapshot(makeState()).config.connections[0]!;
}

const location = { bucket: "example-backups", connectionId: activeConnection().id };

const paletteRoutes: [string, Expectation, WorkspaceOptions?][] = [
	["refresh", (api) => expect(api.listPrefix).toHaveBeenCalledOnce()],
	["new-tab", () => expect(getRendererActiveTab()?.id).not.toBe(makeState().activeTabId)],
	["close-tab", (api) => expect(api.closeTab).toHaveBeenCalledWith(makeState().activeTabId)],
	["focus-path", () => expect(document.activeElement).toBe(pathInput)],
	["new-connection", () => expect(getDialogState()).toEqual({ kind: "connection" })],
	[
		"add-manual-bucket",
		() => expect(getDialogState()).toMatchObject({ kind: "manual-bucket", origin: "command-palette" }),
	],
	[
		"edit-active-connection",
		(api) => {
			expect(getDialogState()).toMatchObject({ kind: "connection", connection: activeConnection() });
			expect(api.testConnection).not.toHaveBeenCalled();
		},
	],
	[
		"test-active-connection",
		(api) => {
			expect(getDialogState()).toMatchObject({ kind: "connection", connection: activeConnection() });
			expect(api.testConnection).toHaveBeenCalledOnce();
		},
	],
	["import-connections", (api) => expect(api.importCandidates).toHaveBeenCalledOnce()],
	[
		"toggle-inspector",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ inspectorOpen: false })),
	],
	[
		"toggle-transfers",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ transferDrawerOpen: false })),
	],
	["refresh-buckets", (api) => expect(vi.mocked(api.listBuckets).mock.lastCall?.[0]).toBe(activeConnection().id)],
	[
		"open-diagnostics",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ diagnosticsOpen: true })),
	],
	[
		"close-diagnostics",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ diagnosticsOpen: false })),
		{ layout: { diagnosticsOpen: true } },
	],
	[
		"download",
		(api) => {
			expect(api.localPathExists).toHaveBeenCalledOnce();
			expect(api.startDownload).toHaveBeenCalledOnce();
		},
	],
	[
		"download-options",
		(api) => {
			expect(getDialogState().kind).toBe("download");
			expect(api.startDownload).not.toHaveBeenCalled();
		},
	],
	["upload", (api) => expect(api.chooseUploadPaths).toHaveBeenCalledOnce()],
	[
		"delete-selection",
		() => expect(getDialogState()).toMatchObject({ kind: "confirm-delete", keys: ["manifest.json"] }),
	],
	[
		"rename-selection",
		() => expect(getDialogState()).toMatchObject({ kind: "rename", operation: "move", rows: [manifestRow] }),
	],
	[
		"copy-selection",
		() => expect(getDialogState()).toMatchObject({ kind: "rename", operation: "copy", rows: [manifestRow] }),
	],
	[
		"preview-object",
		(api) => expect(api.preview).toHaveBeenCalledWith(expect.objectContaining({ key: "manifest.json" })),
	],
	["edit-tags", () => expect(getDialogState()).toMatchObject({ kind: "tags", key: "manifest.json" })],
	["edit-metadata", () => expect(getDialogState()).toMatchObject({ kind: "metadata", key: "manifest.json" })],
	["presign-object", () => expect(getDialogState()).toMatchObject({ kind: "presign", key: "manifest.json" })],
	[
		"select-all",
		() => expect(getRendererActiveTab()?.selectedRowIds).toEqual([manifestRow.id, folderRow.id]),
		{ selected: [] },
	],
	["copy-key", () => expect(clipboardWrite).toHaveBeenCalledWith("manifest.json")],
	["copy-uri", () => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/manifest.json")],
	[
		"calculate-folder-size",
		(api) => expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
		{ selected: [folderRow] },
	],
	[
		"connection:connection-2",
		() => expect(getRendererActiveTab()?.connectionId).toBe("connection-2"),
		{
			snapshot: (snapshot) => {
				snapshot.config.connections.push({ ...activeConnection(), id: "connection-2" as ConnectionId });
			},
		},
	],
	["bucket:archive", () => expect(getRendererActiveTab()?.bucket).toBe("archive")],
	["jump:logs/2026/", (api) => expect(vi.mocked(api.directJump).mock.lastCall).toContain("logs/2026/")],
];

const paletteGuards: [string, Expectation][] = [
	["refresh-buckets", (api) => expect(api.listBuckets).not.toHaveBeenCalled()],
	["edit-active-connection", () => expect(getDialogState().kind).toBe("none")],
	[
		"test-active-connection",
		(api) => {
			expect(getDialogState().kind).toBe("none");
			expect(api.testConnection).not.toHaveBeenCalled();
		},
	],
	["import-connections", (api) => expect(api.importCandidates).not.toHaveBeenCalled()],
	["preview-object", (api) => expect(api.preview).not.toHaveBeenCalled()],
	["edit-tags", (api) => expect(api.headObject).not.toHaveBeenCalled()],
	["edit-metadata", (api) => expect(api.headObject).not.toHaveBeenCalled()],
	["presign-object", (api) => expect(api.headObject).not.toHaveBeenCalled()],
	["copy-key", () => expect(clipboardWrite).not.toHaveBeenCalled()],
	["copy-uri", () => expect(clipboardWrite).not.toHaveBeenCalled()],
	["calculate-folder-size", (api) => expect(api.calculateFolderSize).not.toHaveBeenCalled()],
];

const nativeRoutes: [NativeMenuCommand, Expectation, WorkspaceOptions?][] = [
	["command-palette", () => expect(isCommandPaletteOpen()).toBe(true)],
	["new-connection", () => expect(getDialogState()).toEqual({ kind: "connection" })],
	[
		"edit-connection",
		() => expect(getDialogState()).toMatchObject({ kind: "connection", connection: activeConnection() }),
	],
	["import-connections", (api) => expect(api.importCandidates).toHaveBeenCalledOnce()],
	["new-tab", () => expect(getRendererActiveTab()?.id).not.toBe(makeState().activeTabId)],
	["close-tab", (api) => expect(api.closeTab).toHaveBeenCalledWith(makeState().activeTabId)],
	["download", (api) => expect(api.startDownload).toHaveBeenCalledOnce()],
	["upload", (api) => expect(api.chooseUploadPaths).toHaveBeenCalledOnce()],
	["copy-key", () => expect(clipboardWrite).toHaveBeenCalledWith("manifest.json")],
	["copy-uri", () => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/manifest.json")],
	[
		"rename-selection",
		() =>
			expect(getDialogState()).toMatchObject({ kind: "rename", operation: "move", singleObjectName: "manifest.json" }),
	],
	[
		"delete-selection",
		() => expect(getDialogState()).toMatchObject({ kind: "confirm-delete", keys: ["manifest.json"] }),
	],
	[
		"select-all",
		() => expect(getRendererActiveTab()?.selectedRowIds).toEqual([manifestRow.id, folderRow.id]),
		{ selected: [] },
	],
	[
		"toggle-inspector",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ inspectorOpen: false })),
	],
	[
		"toggle-transfers",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ transferDrawerOpen: false })),
	],
	[
		"toggle-diagnostics",
		(api) => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ diagnosticsOpen: true })),
	],
	[
		"back",
		() => expect(getRendererActiveTab()?.prefix).toBe("older/"),
		{ tab: { historyBack: [{ ...location, prefix: "older/" }] } },
	],
	[
		"forward",
		() => expect(getRendererActiveTab()?.prefix).toBe("newer/"),
		{ tab: { historyForward: [{ ...location, prefix: "newer/" }] } },
	],
	["up", () => expect(getRendererActiveTab()?.prefix).toBe("")],
	["focus-path", () => expect(document.activeElement).toBe(pathInput)],
	["refresh", (api) => expect(api.listPrefix).toHaveBeenCalledOnce()],
];

const nativeGuards: [NativeMenuCommand, Expectation][] = [
	["edit-connection", () => expect(getDialogState().kind).toBe("none")],
	["import-connections", (api) => expect(api.importCandidates).not.toHaveBeenCalled()],
	["toggle-diagnostics", (api) => expect(api.setLayout).not.toHaveBeenCalled()],
	["refresh", (api) => expect(api.listPrefix).not.toHaveBeenCalled()],
];

const nativeTransientSurfaceGuards: [NativeMenuCommand, Expectation][] = [
	["command-palette", () => expect(isCommandPaletteOpen()).toBe(false)],
	["close-tab", (api) => expect(api.closeTab).not.toHaveBeenCalled()],
	["refresh", (api) => expect(api.listPrefix).not.toHaveBeenCalled()],
	["toggle-inspector", (api) => expect(api.setLayout).not.toHaveBeenCalled()],
];

describe("palette command routing", () => {
	it.each(paletteRoutes)("routes %s to its action for the current workspace", async (value, expectRouted, options) => {
		const api = openWorkspace(options);

		await runPaletteAction(value);

		expectRouted(api);
	});
});

describe("palette command guards", () => {
	it.each(paletteGuards)("leaves %s inert without required active state", async (value, expectInert) => {
		const api = openWorkspace({
			selected: [],
			snapshot: (snapshot) => {
				snapshot.config.connections = [];
				snapshot.capabilities.importAwsReadable = false;
			},
			tab: { bucket: undefined },
		});

		await runPaletteAction(value);

		expectInert(api);
	});

	it("leaves palette refresh inert without an active tab", async () => {
		const api = openWorkspace({
			snapshot: (snapshot) => {
				snapshot.state = { ...snapshot.state, activeTabId: undefined, tabs: [] };
			},
		});

		await runPaletteAction("refresh");

		expect(api.listPrefix).not.toHaveBeenCalled();
	});

	it("does not copy a native S3 URI without a bucket", async () => {
		openWorkspace({ tab: { bucket: undefined } });

		await runNativeMenuCommand("copy-uri");

		expect(clipboardWrite).not.toHaveBeenCalled();
	});
});

describe("native menu command routing", () => {
	it.each(nativeRoutes)("routes %s to its action for the current workspace", async (command, expectRouted, options) => {
		const api = openWorkspace(options);

		await runNativeMenuCommand(command);

		expectRouted(api);
	});
});

describe("native menu command guards", () => {
	it.each(nativeGuards)("leaves unavailable %s inert", async (command, expectInert) => {
		const api = installMockApi();

		await runNativeMenuCommand(command);

		expectInert(api);
	});

	it.each(nativeTransientSurfaceGuards)(
		"leaves %s inert while a transient surface is open",
		async (command, expectInert) => {
			const api = openWorkspace();
			setDialog({ kind: "connection" });

			await runNativeMenuCommand(command);

			expectInert(api);
		},
	);

	// Diagnostics is itself a transient surface, so the native toggle can open
	// the panel but never reaches it to close it.
	it("leaves toggle-diagnostics inert while diagnostics is open", async () => {
		const api = openWorkspace({ layout: { diagnosticsOpen: true } });

		await runNativeMenuCommand("toggle-diagnostics");

		expect(api.setLayout).not.toHaveBeenCalled();
	});
});
