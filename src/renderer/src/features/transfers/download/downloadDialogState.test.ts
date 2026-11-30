import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../../shared/types.js";
import type { DownloadDialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import {
	downloadDialogModel,
	downloadDialogWithField,
	isSameDownloadDialogScope,
	updateDownloadDialogField,
} from "./downloadDialogState.js";

describe("downloadDialogState", () => {
	it("builds the single-object download model with a selection-relative preview", () => {
		expect(downloadDialogModel(downloadDialog({ keys: ["logs/app.log"], prefixes: [] }))).toEqual({
			conflictPolicyOptions: [
				{ value: "rename", label: "Keep both" },
				{ value: "overwrite", label: "Overwrite" },
				{ value: "skip", label: "Skip" },
			],
			destinationDescription: "Saves as /tmp/downloads/app.log",
			destinationPlaceholder: "Choose a download folder",
			pathLayoutOption: {
				description: "Recreates logs/ inside the destination.",
				label: "Keep the full path from the bucket root",
			},
			showRememberDefault: true,
			showSaveAsFileButton: true,
			startButton: {
				ariaLabel: "Start download",
				label: "Start",
			},
			summary: "1 file",
		});
	});

	it("previews the bucket layout when the dialog keeps full paths", () => {
		expect(downloadDialogModel(downloadDialog({ keys: ["logs/app.log"], pathLayout: "bucket" }))).toMatchObject({
			destinationDescription: "Saves as /tmp/downloads/logs/app.log",
		});
		expect(
			downloadDialogModel(downloadDialog({ keys: [], prefixes: ["logs/archive/"], pathLayout: "bucket" })),
		).toMatchObject({
			destinationDescription: "Saves into /tmp/downloads/logs/archive/",
			pathLayoutOption: {
				description: "Recreates logs/ inside the destination.",
				label: "Keep the full path from the bucket root",
			},
			summary: "1 folder",
		});
		expect(
			downloadDialogModel(
				downloadDialog({
					keys: ["logs/app.log"],
					prefixes: ["logs/archive/"],
					pathLayout: "bucket",
				}),
			),
		).toMatchObject({
			destinationDescription: "Recreates each item's full bucket path inside this folder.",
		});
	});

	it("describes folder and batch selections without a per-item preview", () => {
		expect(downloadDialogModel(downloadDialog({ keys: [], prefixes: ["logs/archive/"] }))).toMatchObject({
			destinationDescription: "Saves into /tmp/downloads/archive/",
			showSaveAsFileButton: false,
			summary: "1 folder",
		});
		expect(
			downloadDialogModel(
				downloadDialog({
					keys: ["logs/app.log", "logs/error.log"],
					prefixes: ["logs/archive/"],
				}),
			),
		).toMatchObject({
			destinationDescription: "Files are saved into this folder; folders keep their contents.",
			showSaveAsFileButton: false,
			summary: "2 files and 1 folder",
		});
	});

	it("hides the path layout option when nothing would be stripped or an exact file is chosen", () => {
		expect(downloadDialogModel(downloadDialog({ keys: ["manifest.json"] }))).toMatchObject({
			destinationDescription: "Saves as /tmp/downloads/manifest.json",
			pathLayoutOption: undefined,
		});
		expect(downloadDialogModel(downloadDialog({ destination: "  " }))).toMatchObject({
			destinationDescription: undefined,
		});
		expect(
			downloadDialogModel(downloadDialog({ destination: "/tmp/custom.log", destinationKind: "file" })),
		).toMatchObject({
			destinationDescription: "This object will be saved to the exact file path shown.",
			destinationPlaceholder: "Choose an exact file path",
			pathLayoutOption: undefined,
			showRememberDefault: false,
		});
	});
});

describe("download dialog field edits", () => {
	it("updates fields only on matching download dialog scopes", () => {
		const dialog = downloadDialog();

		expect(downloadDialogWithField(dialog, dialog, "destination", "/tmp/other")).toEqual({
			...dialog,
			destination: "/tmp/other",
		});
		expect(
			downloadDialogWithField(downloadDialog({ keys: ["logs/other.json"] }), dialog, "destination", "/tmp/other"),
		).toEqual(downloadDialog({ keys: ["logs/other.json"] }));
		expect(downloadDialogWithField({ kind: "none" }, dialog, "alwaysAsk", true)).toEqual({
			kind: "none",
		});
	});

	it("matches source, selected rows, prefixes, and destination mode", () => {
		const dialog = downloadDialog();

		expect(isSameDownloadDialogScope(dialog, dialog)).toBe(true);
		expect(isSameDownloadDialogScope(downloadDialog({ prefixes: ["logs/"] }), dialog)).toBe(false);
		expect(isSameDownloadDialogScope(downloadDialog({ destinationKind: "file" }), dialog)).toBe(false);
	});

	it("writes matching field updates to the dialog store", () => {
		const dialog = downloadDialog();
		setDialog(dialog);

		updateDownloadDialogField(dialog, "rememberDefault", true);

		expect(getDialogState()).toEqual({ ...dialog, rememberDefault: true });
	});
});

function downloadDialog(overrides: Partial<DownloadDialogState> = {}): DownloadDialogState {
	return {
		kind: "download",
		keys: ["logs/app.log"],
		prefixes: [],
		source: {
			bucket: "example-backups",
			connectionId: "connection-1" as ConnectionId,
			prefix: "logs/",
			tabId: "tab-1" as BrowseTabState["id"],
		},
		destination: "/tmp/downloads",
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: false,
		alwaysAsk: false,
		...overrides,
	};
}
