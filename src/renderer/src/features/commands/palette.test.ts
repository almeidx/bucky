import { describe, expect, it } from "vitest";
import type {
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	ObjectRow,
	RendererConfig,
	RendererConnectionMetadata,
	RendererSnapshot,
	TabId,
} from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSources.js";
import {
	buildPaletteActions,
	type PaletteAction,
	paletteActionDescription,
	paletteActionGroup,
	paletteActionShortcut,
} from "./palette.js";

describe("palette listing", () => {
	it("builds static, selection, connection, and bucket command groups in display order", () => {
		const actions = listPaletteActions({
			buckets: [bucket("logs")],
			includeJumpAction: false,
			importAvailable: true,
			query: "",
			selectedRows: [objectRow("configs/app.json")],
			snapshot: snapshot({
				connections: [connection("aws", "AWS"), connection("r2", "R2")],
			}),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions.map((action) => action.value)).toEqual([
			"refresh",
			"new-tab",
			"close-tab",
			"focus-path",
			"new-connection",
			"edit-active-connection",
			"test-active-connection",
			"add-manual-bucket",
			"refresh-buckets",
			"import-connections",
			"toggle-inspector",
			"toggle-transfers",
			"theme-system",
			"theme-light",
			"theme-dark",
			"open-diagnostics",
			"select-all",
			"upload",
			"download",
			"download-options",
			"copy-key",
			"copy-uri",
			"copy-selection",
			"delete-selection",
			"rename-selection",
			"preview-object",
			"edit-tags",
			"edit-metadata",
			"copy-public-url",
			"presign-object",
			"connection:aws",
			"connection:r2",
			"bucket:logs",
		]);
		expect(actions.at(-1)).toEqual({
			current: true,
			label: "Open Bucket: logs",
			value: "bucket:logs",
		});
	});

	it("filters labels case-insensitively and appends jump commands after filtering", () => {
		const actions = listPaletteActions({
			buckets: [bucket("archive")],
			includeJumpAction: true,
			importAvailable: false,
			query: "CONFIGS/",
			selectedRows: [],
			snapshot: snapshot({ connections: [connection("aws", "AWS")] }),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions).toEqual([{ value: "jump:CONFIGS/", label: "Jump to Path: CONFIGS/" }]);
	});

	it("marks download commands unavailable while an attempt is being prepared", () => {
		const actions = listPaletteActions({
			buckets: [],
			downloadPending: true,
			includeJumpAction: false,
			importAvailable: false,
			query: "download",
			selectedRows: [objectRow("manifest.json")],
			snapshot: snapshot(),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions).toEqual([
			{
				disabledReason: "Preparing download.",
				label: "Download Selection",
				pending: true,
				value: "download",
			},
			{
				disabled: true,
				label: "Download Options",
				value: "download-options",
			},
		]);
	});

	it("matches command vocabulary beyond the visible label", () => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: false,
			importAvailable: false,
			query: "generate url",
			selectedRows: [objectRow("configs/app.json")],
			snapshot: snapshot(),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions).toEqual([{ value: "presign-object", label: "Create Presigned URL" }]);
	});

	it("marks the active connection and searches compact connection metadata", () => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: false,
			importAvailable: false,
			query: "custom us-east akia",
			selectedRows: [],
			snapshot: snapshot({ connections: [connection("aws", "Production")] }),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions).toEqual([
			{
				current: true,
				keywords: ["switch", "connection"],
				label: "Production",
				metadata: "Custom S3-compatible · us-east-1 · AKIA...",
				value: "connection:aws",
			},
		]);
	});

	it("marks only the opening bucket pending while retaining the current bucket", () => {
		const actions = listPaletteActions({
			buckets: [bucket("logs"), bucket("reports")],
			includeJumpAction: false,
			importAvailable: false,
			openingBucket: "reports",
			query: "open bucket",
			selectedRows: [],
			snapshot: snapshot(),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions).toEqual([
			{
				current: true,
				label: "Open Bucket: logs",
				value: "bucket:logs",
			},
			{
				label: "Open Bucket: reports",
				pending: true,
				value: "bucket:reports",
			},
		]);
	});

	it("offers direct theme choices and matches the system choice by appearance vocabulary", () => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: false,
			importAvailable: false,
			query: "automatic appearance",
			selectedRows: [],
			snapshot: snapshot(),
			tab: undefined,
		});

		expect(actions).toEqual([{ value: "theme-system", label: "Use System Theme" }]);
	});

	it.each([
		[false, "Show Inspector"],
		[true, "Hide Inspector"],
	])("describes the inspector action from its current state", (inspectorOpen, label) => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: false,
			importAvailable: false,
			query: "inspector",
			selectedRows: [],
			snapshot: snapshot({ inspectorOpen }),
			tab: undefined,
		});

		expect(actions).toEqual([{ value: "toggle-inspector", label }]);
	});

	it("hides connection-scoped static actions without an active connection", () => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: true,
			importAvailable: false,
			query: "connection",
			selectedRows: [],
			snapshot: snapshot({
				connections: [connection("aws", "AWS")],
				diagnosticsOpen: true,
			}),
			tab: undefined,
		});

		expect(actions).toEqual([
			{ value: "new-connection", label: "New Connection" },
			{
				keywords: ["switch", "connection"],
				label: "AWS",
				metadata: "Custom S3-compatible · us-east-1 · AKIA...",
				value: "connection:aws",
			},
		]);
	});

	it("keeps prefix selections on batch commands only", () => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: false,
			importAvailable: false,
			query: "",
			selectedRows: [{ ...objectRow("photos/"), type: "prefix" }],
			snapshot: snapshot(),
			tab: tab({ bucket: "logs", connectionId: connectionId("aws") }),
		});

		expect(actions.map((action) => action.value)).toContain("rename-selection");
		expect(actions).toContainEqual({
			value: "calculate-folder-size",
			label: "Calculate Folder Size",
		});
		expect(actions.map((action) => action.value)).not.toContain("preview-object");
		expect(actions.map((action) => action.value)).not.toContain("presign-object");
	});

	it("keeps URI copy visible but unavailable without a bucket", () => {
		const actions = listPaletteActions({
			buckets: [],
			includeJumpAction: false,
			importAvailable: false,
			query: "copy s3",
			selectedRows: [objectRow("configs/app.json")],
			snapshot: snapshot(),
			tab: tab({ bucket: undefined, connectionId: connectionId("aws") }),
		});

		expect(actions).toEqual([
			{
				disabledReason: "Bucket required.",
				label: "Copy S3 URIs",
				value: "copy-uri",
			},
		]);
	});
});

describe("palette presentation", () => {
	it.each([
		["select-all", "Objects"],
		["upload", "Objects"],
		["download", "Selection"],
		["presign-object", "Selection"],
	])("separates object-wide commands from selection-context commands", (value, group) => {
		expect(paletteActionGroup(value)).toBe(group);
	});

	it.each([
		[{ value: "refresh", label: "Refresh" }, undefined],
		[{ value: "connection:aws", label: "AWS" }, undefined],
		[{ value: "bucket:logs", label: "Open Bucket: logs" }, undefined],
		[{ value: "theme-system", label: "Use System Theme" }, undefined],
		[{ value: "download", label: "Download Selection" }, "Uses your saved download destination when available."],
		[
			{ value: "test-active-connection", label: "Test Active Connection" },
			"Tests saved settings; unsaved edits are excluded.",
		],
	])("describes only commands with non-obvious behavior", (action, description) => {
		expect(paletteActionDescription(action)).toBe(description);
	});
});

describe("palette shortcut hints", () => {
	it.each([
		["close-tab", "Ctrl W"],
		["copy-uri", "Ctrl Shift C"],
		["delete-selection", "Delete"],
		["preview-object", "Space"],
		["rename-selection", "F2"],
		["toggle-transfers", undefined],
		["bucket:logs", undefined],
	])("shows the key that runs %s", (value, hint) => {
		expect(paletteActionShortcut(value, "Linux x86_64")).toBe(hint);
	});

	it("names the primary modifier the way the platform does", () => {
		expect(paletteActionShortcut("new-tab", "MacIntel")).toBe("⌘ T");
	});
});

/** Lists the palette for a workspace described the way the stores would hold it. */
function listPaletteActions(input: {
	buckets: BucketSummary[];
	downloadPending?: boolean;
	includeJumpAction: boolean;
	importAvailable: boolean;
	openingBucket?: string;
	query: string;
	selectedRows: ObjectRow[];
	snapshot: RendererSnapshot;
	tab?: BrowseTabState;
}): PaletteAction[] {
	const { snapshot, tab } = input;
	return buildPaletteActions({
		buckets: input.buckets,
		connections: snapshot.config.connections,
		context: {
			tab,
			connection: snapshot.config.connections.find((candidate) => candidate.id === tab?.connectionId),
			layout: snapshot.state.layout,
			importAvailable: input.importAvailable,
			loadedRowCount: 0,
			rows: input.selectedRows,
			source: dialogSourceFromTab(tab),
			downloadPending: Boolean(input.downloadPending),
			folderSizePrefixRequests: [],
		},
		includeJumpAction: input.includeJumpAction,
		openingBucket: input.openingBucket,
		query: input.query,
	});
}

function snapshot({
	connections = [],
	diagnosticsOpen = false,
	inspectorOpen = false,
}: {
	connections?: RendererConnectionMetadata[];
	diagnosticsOpen?: boolean;
	inspectorOpen?: boolean;
} = {}): RendererSnapshot {
	return {
		capabilities: {
			desktopIntegration: "electron-shell",
			importAwsReadable: false,
			importRcloneReadable: false,
			keyringAvailable: true,
			warnings: [],
		},
		config: {
			alwaysAskDownloadDirectory: false,
			connections,
			rowSoftCeiling: 1000,
			schemaVersion: 1,
			verboseLogging: false,
		} satisfies RendererConfig,
		diagnostics: [],
		state: {
			layout: {
				diagnosticsOpen,
				inspectorOpen,
				transferDrawerOpen: false,
			},
			recentReports: [],
			schemaVersion: 1,
			tabs: [],
		},
		transfers: [],
	};
}

function connection(id: string, displayName: string): RendererConnectionMetadata {
	return {
		acceptedHttpWarning: false,
		acceptedTlsWarning: false,
		addressing: "virtual",
		bucketRegions: {},
		createdAt: "2026-07-02T00:00:00.000Z",
		displayName,
		endpoint: "https://s3.example.com",
		id: connectionId(id),
		lastValidation: undefined,
		maskedAccessKeyId: "AKIA...",
		pinnedBuckets: [],
		provider: "custom",
		region: "us-east-1",
		secretStorage: "keyring",
		skipTlsVerify: false,
		status: "verified",
		updatedAt: "2026-07-02T00:00:00.000Z",
	};
}

function connectionId(id: string): ConnectionId {
	return id as ConnectionId;
}

function tab({ bucket, connectionId }: { bucket?: string; connectionId?: ConnectionId }): BrowseTabState {
	return {
		bucket,
		connectionId,
		filterText: "",
		id: "tab-1" as TabId,
		loaded: true,
		prefix: "",
		selectedKeys: [],
	};
}

function bucket(name: string): BucketSummary {
	return {
		manuallyPinned: false,
		name,
		status: "verified",
	};
}

function objectRow(key: string) {
	return {
		displayName: key,
		id: key,
		key,
		type: "object" as const,
	};
}
