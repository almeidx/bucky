import { describe, expect, it } from "vitest";
import type { ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, DownloadDialogState } from "../../state/dialogStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
	STALE_DOWNLOAD_SELECTION_STATUS,
	closeDownloadDialogForSource,
	closeMatchingDownloadDialog,
	defaultDownloadStartRequest,
	downloadConfirmationDestinationIntent,
	downloadConfirmationPreferencesUpdate,
	downloadConfirmationStartRequest,
	downloadDialogState,
	downloadDirectoryPickerDefault,
	downloadFailureStatus,
	downloadFilePickerDefault,
	downloadOptionsDialogState,
	downloadSelectionFromRows,
	initialDownloadRequestIntent,
	selectedDownloadDestinationDialog,
	staleDownloadSelectionObjectPage,
	type DownloadSelection,
} from "./downloadActions.js";

const connectionId = "connection-1" as ConnectionId;
const source: DialogSource = {
	tabId: "tab-1" as TabId,
	connectionId,
	bucket: "example-backups",
	prefix: "",
};

const objectRow: ObjectRow = {
	id: "object:manifest.json",
	type: "object",
	key: "manifest.json",
	displayName: "manifest.json",
};

const prefixRow: ObjectRow = {
	id: "prefix:configs/",
	type: "prefix",
	key: "configs/",
	displayName: "configs",
};

const defaultDestination = "/tmp/default-downloads";

const manifestSelection: DownloadSelection = {
	keys: ["manifest.json"],
	prefixes: [],
};

const batchSelection: DownloadSelection = {
	keys: ["manifest.json"],
	prefixes: ["configs/"],
};

describe("download request selection state", () => {
	it.each([
		{ name: "empty selections", rows: [], expected: undefined },
		{
			name: "object-only selections",
			rows: [objectRow],
			expected: { keys: ["manifest.json"], prefixes: [] },
		},
		{
			name: "prefix-only selections",
			rows: [prefixRow],
			expected: { keys: [], prefixes: ["configs/"] },
		},
		{
			name: "mixed selections",
			rows: [prefixRow, objectRow],
			expected: { keys: ["manifest.json"], prefixes: ["configs/"] },
		},
	])("splits $name into object keys and prefixes", ({ rows, expected }) => {
		expect(downloadSelectionFromRows(rows)).toEqual(expected);
	});
});

describe("download request dialog state", () => {
	it("builds an ask-first dialog that can remember a missing default destination", () => {
		expect(
			downloadDialogState({
				alwaysAsk: true,
				defaultDestination: "",
				selection: manifestSelection,
				source,
			}),
		).toEqual({
			kind: "download",
			keys: ["manifest.json"],
			prefixes: [],
			source,
			destination: "",
			destinationKind: "directory",
			pathLayout: "selection",
			conflictPolicy: "rename",
			rememberDefault: true,
			alwaysAsk: true,
		});
	});

	it("builds stored-default option dialogs without remembering the default again", () => {
		expect(downloadOptionsDialogState(manifestSelection, source, defaultDestination)).toEqual({
			kind: "download",
			keys: ["manifest.json"],
			prefixes: [],
			source,
			destination: defaultDestination,
			destinationKind: "directory",
			pathLayout: "selection",
			conflictPolicy: "rename",
			rememberDefault: false,
			alwaysAsk: false,
		});
	});
});

describe("download request intent state", () => {
	it.each([
		{
			name: "no stored default exists",
			input: { defaultDestination: "" },
			expectedAlwaysAsk: false,
			expectedDestination: "",
		},
		{
			name: "the caller forces options despite a stored default",
			input: { defaultDestination, forceOptions: true },
			expectedAlwaysAsk: false,
			expectedDestination: defaultDestination,
		},
		{
			name: "preferences require always asking for the destination",
			input: { alwaysAskDownloadDirectory: true, defaultDestination },
			expectedAlwaysAsk: true,
			expectedDestination: defaultDestination,
		},
	])("opens a dialog when $name", ({ input, expectedAlwaysAsk, expectedDestination }) => {
		expect(initialDownloadRequestIntent({ ...input, selection: manifestSelection, source })).toEqual({
			kind: "open-dialog",
			dialog: downloadDialogState({
				alwaysAsk: expectedAlwaysAsk,
				defaultDestination: expectedDestination,
				selection: manifestSelection,
				source,
			}),
		});
	});

	it("opens stored-default options for batch, multi-object and prefix-only selections", () => {
		const multiObjectSelection = { keys: ["manifest.json", "logs/app.log"], prefixes: [] };
		const prefixOnlySelection = { keys: [], prefixes: ["configs/"] };

		expect(
			initialDownloadRequestIntent({
				defaultDestination,
				selection: batchSelection,
				source,
			}),
		).toEqual({
			kind: "open-dialog",
			dialog: downloadOptionsDialogState(batchSelection, source, defaultDestination),
		});
		expect(
			initialDownloadRequestIntent({
				defaultDestination,
				selection: multiObjectSelection,
				source,
			}),
		).toEqual({
			kind: "open-dialog",
			dialog: downloadOptionsDialogState(multiObjectSelection, source, defaultDestination),
		});
		expect(
			initialDownloadRequestIntent({
				defaultDestination,
				selection: prefixOnlySelection,
				source,
			}),
		).toEqual({
			kind: "open-dialog",
			dialog: downloadOptionsDialogState(prefixOnlySelection, source, defaultDestination),
		});
	});

	it("builds stored-default target checks and quick-start requests for one object", () => {
		const selection = { keys: ["logs/app.log"], prefixes: [] };
		const defaultDestinationWithSlash = `${defaultDestination}/`;

		expect(
			initialDownloadRequestIntent({
				defaultDestination: defaultDestinationWithSlash,
				selection,
				source,
			}),
		).toEqual({
			kind: "check-target",
			optionsDialog: downloadOptionsDialogState(selection, source, defaultDestinationWithSlash),
			startRequest: defaultDownloadStartRequest(selection, source, defaultDestinationWithSlash),
			targetPath: "/tmp/default-downloads/app.log",
		});
		expect(defaultDownloadStartRequest(selection, source, defaultDestinationWithSlash)).toEqual({
			connectionId,
			bucket: "example-backups",
			keys: ["logs/app.log"],
			prefixes: [],
			destination: defaultDestinationWithSlash,
			destinationKind: "directory",
			pathLayout: "selection",
			conflictPolicy: "ask",
		});
	});
});

describe("download confirmation state", () => {
	it("uses a trimmed dialog destination without opening a picker", () => {
		expect(downloadConfirmationDestinationIntent(downloadDialog({ destination: " /tmp/logs " }))).toEqual({
			destination: "/tmp/logs",
			kind: "selected",
		});
	});

	it("plans directory and file destination picker defaults", () => {
		expect(downloadConfirmationDestinationIntent(downloadDialog(), "/tmp/defaults")).toEqual({
			defaultDirectory: "/tmp/defaults",
			kind: "choose-directory",
		});
		expect(
			downloadConfirmationDestinationIntent(
				downloadDialog({
					destinationKind: "file",
					keys: ["logs/app.log"],
				}),
				"/tmp/defaults/",
			),
		).toEqual({
			defaultPath: "/tmp/defaults/app.log",
			kind: "choose-file",
		});
		expect(
			downloadConfirmationDestinationIntent(
				downloadDialog({
					destinationKind: "file",
					keys: [],
				}),
			),
		).toEqual({
			defaultPath: "download",
			kind: "choose-file",
		});
	});

	it("plans download preference persistence only when needed", () => {
		expect(
			downloadConfirmationPreferencesUpdate({
				destination: "/tmp/new-default",
				dialog: downloadDialog({ rememberDefault: true }),
			}),
		).toEqual({
			alwaysAskDownloadDirectory: false,
			defaultDownloadDirectory: "/tmp/new-default",
		});
		expect(
			downloadConfirmationPreferencesUpdate({
				alwaysAskDownloadDirectory: false,
				defaultDownloadDirectory: "/tmp/current-default",
				destination: "/tmp/one-off",
				dialog: downloadDialog({ alwaysAsk: true, rememberDefault: false }),
			}),
		).toEqual({
			alwaysAskDownloadDirectory: true,
			defaultDownloadDirectory: "/tmp/current-default",
		});
		expect(
			downloadConfirmationPreferencesUpdate({
				alwaysAskDownloadDirectory: false,
				defaultDownloadDirectory: "/tmp/current-default",
				destination: "/tmp/exact-file",
				dialog: downloadDialog({
					destinationKind: "file",
					rememberDefault: true,
				}),
			}),
		).toBeUndefined();
		expect(
			downloadConfirmationPreferencesUpdate({
				alwaysAskDownloadDirectory: false,
				destination: "/tmp/one-off",
				dialog: downloadDialog({ rememberDefault: false }),
			}),
		).toBeUndefined();
	});

	it("builds start-download requests from the dialog and chosen destination", () => {
		expect(
			downloadConfirmationStartRequest(
				downloadDialog({
					conflictPolicy: "overwrite",
					destinationKind: "file",
					keys: ["manifest.json"],
					prefixes: ["configs/"],
				}),
				"/tmp/manifest.json",
			),
		).toEqual({
			bucket: "example-backups",
			connectionId: "connection-1",
			conflictPolicy: "overwrite",
			destination: "/tmp/manifest.json",
			destinationKind: "file",
			keys: ["manifest.json"],
			pathLayout: "selection",
			prefixes: ["configs/"],
		});
	});
});

describe("download destination picker state", () => {
	it("builds directory picker defaults from dialog destination or stored defaults", () => {
		expect(downloadDirectoryPickerDefault(downloadDialog({ destination: "/tmp/current" }))).toBe("/tmp/current");
		expect(downloadDirectoryPickerDefault(downloadDialog(), "/tmp/default")).toBe("/tmp/default");
		expect(downloadDirectoryPickerDefault(downloadDialog())).toBeUndefined();
	});

	it("builds file picker defaults from directory and file destinations", () => {
		expect(downloadFilePickerDefault(downloadDialog({ destination: "/tmp/default" }))).toBe(
			"/tmp/default/manifest.json",
		);
		expect(downloadFilePickerDefault(downloadDialog(), "/tmp/default/")).toBe("/tmp/default/manifest.json");
		expect(
			downloadFilePickerDefault(
				downloadDialog({
					destination: "/tmp/custom-name.json",
					destinationKind: "file",
				}),
			),
		).toBe("/tmp/custom-name.json");
	});

	it("updates matching download dialogs with selected directory and file destinations", () => {
		const expected = downloadDialog();
		expect(selectedDownloadDestinationDialog(expected, expected, "/tmp/downloads", "directory")).toEqual({
			...downloadDialog(),
			destination: "/tmp/downloads",
			destinationKind: "directory",
		});
		expect(selectedDownloadDestinationDialog(expected, expected, "/tmp/manifest.json", "file")).toEqual({
			...downloadDialog(),
			destination: "/tmp/manifest.json",
			destinationKind: "file",
			rememberDefault: false,
		});
	});

	it("leaves non-download and stale-source dialogs unchanged", () => {
		const noneDialog: DialogState = { kind: "none" };
		const staleDialog = downloadDialog({
			source: { ...source, prefix: "archive/" },
		});

		const expected = downloadDialog();
		expect(selectedDownloadDestinationDialog(noneDialog, expected, "/tmp/downloads", "directory")).toBe(noneDialog);
		expect(selectedDownloadDestinationDialog(staleDialog, expected, "/tmp/downloads", "directory")).toBe(staleDialog);
		expect(selectedDownloadDestinationDialog(staleDialog, expected, "/tmp/manifest.json", "file")).toBe(staleDialog);
	});
});

describe("download stale guard state", () => {
	it("closes only matching download dialogs", () => {
		const dialog = downloadDialog();

		expect(closeMatchingDownloadDialog(dialog, dialog)).toEqual({ kind: "none" });
		expect(closeMatchingDownloadDialog({ ...dialog, alwaysAsk: true }, dialog)).toEqual({
			...dialog,
			alwaysAsk: true,
		});
	});

	it("closes download dialogs by source without touching unrelated dialogs", () => {
		const dialog = downloadDialog();

		expect(closeDownloadDialogForSource(dialog, source)).toEqual({ kind: "none" });
		expect(
			closeDownloadDialogForSource(downloadDialog({ source: { ...source, bucket: "logs" } }), source),
		).toMatchObject({ kind: "download", source: { bucket: "logs" } });
		expect(closeDownloadDialogForSource({ kind: "none" }, source)).toEqual({ kind: "none" });
	});

	it("builds stale download object-page status", () => {
		expect(staleDownloadSelectionObjectPage(objectPage())).toEqual({
			...objectPage(),
			status: STALE_DOWNLOAD_SELECTION_STATUS,
		});
	});
});

describe("download failure status", () => {
	it("names the failed step and the cause", () => {
		expect(downloadFailureStatus("destination selection", new Error("Portal picker unavailable."))).toBe(
			"Download destination selection failed: Portal picker unavailable.",
		);
		expect(downloadFailureStatus("target check", new Error("Path probe unavailable."))).toBe(
			"Download target check failed: Path probe unavailable.",
		);
		expect(downloadFailureStatus("start", new Error("Download queue unavailable."))).toBe(
			"Download start failed: Download queue unavailable.",
		);
	});
});

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
	return {
		kind: "download",
		keys: ["manifest.json"],
		prefixes: [],
		source,
		destination: "",
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: true,
		alwaysAsk: false,
		...overrides,
	};
}

function objectPage(): ObjectPageState {
	return {
		rows: [],
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: false,
	};
}
