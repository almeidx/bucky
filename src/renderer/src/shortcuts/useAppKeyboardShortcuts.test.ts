/* @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type { ObjectRow } from "../../../shared/types.js";
import { filterInputRef, pathInputRef } from "../app/focusTargets.js";
import { getDialogState } from "../state/dialogStore.js";
import { setObjectPage } from "../state/objectPageStore.js";
import { getRendererActiveTab, setRendererSnapshot } from "../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../test/appTestFixtures.js";
import { installMockApi } from "../test/appTestRender.js";
import type { AppKeyboardShortcutCommand } from "./appKeyboardShortcutPlan.js";
import { runAppKeyboardShortcutCommand } from "./useAppKeyboardShortcuts.js";

const manifestRow: ObjectRow = {
	displayName: "manifest.json",
	id: "object:manifest.json",
	key: "manifest.json",
	type: "object",
};
const readmeRow: ObjectRow = { displayName: "README.md", id: "object:README.md", key: "README.md", type: "object" };

let api: BuckyApi;
let clipboardWrite: Mock<(text: string) => Promise<void>>;
let pathInput: HTMLInputElement;
let filterInput: HTMLInputElement;

beforeEach(() => {
	clipboardWrite = vi.fn<(text: string) => Promise<void>>(async () => undefined);
	Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
	pathInput = document.createElement("input");
	filterInput = document.createElement("input");
	document.body.append(pathInput, filterInput);
	pathInputRef.current = pathInput;
	filterInputRef.current = filterInput;

	const snapshot = makeSnapshot(
		makeState({ loaded: true, selectedKeys: [manifestRow.key], selectedRowIds: [manifestRow.id] }),
	);
	snapshot.config.defaultDownloadDirectory = "/downloads";
	api = installMockApi(snapshot);
	setRendererSnapshot(snapshot);
	setObjectPage((page) => ({ ...page, rows: [manifestRow, readmeRow] }));
});

afterEach(() => {
	pathInputRef.current = null;
	filterInputRef.current = null;
	document.body.replaceChildren();
});

describe("app keyboard shortcut commands", () => {
	it.each<[AppKeyboardShortcutCommand, () => void]>([
		[{ command: "clear-selected-rows" }, () => expect(getRendererActiveTab()?.selectedRowIds).toEqual([])],
		[
			{ command: "request-delete" },
			() => expect(getDialogState()).toMatchObject({ kind: "confirm-delete", keys: ["manifest.json"] }),
		],
		[
			{ command: "open-single-object-rename" },
			() => expect(getDialogState()).toMatchObject({ kind: "rename", singleObjectName: "manifest.json" }),
		],
		[{ command: "focus-path-input" }, () => expect(document.activeElement).toBe(pathInput)],
		[{ command: "focus-filter-input" }, () => expect(document.activeElement).toBe(filterInput)],
		[{ command: "close-active-tab" }, () => expect(api.closeTab).toHaveBeenCalledWith(makeState().activeTabId)],
		[
			{ command: "toggle-inspector" },
			() => expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ inspectorOpen: false })),
		],
		[{ command: "request-download" }, () => expect(api.startDownload).toHaveBeenCalledOnce()],
		[{ command: "request-upload" }, () => expect(api.chooseUploadPaths).toHaveBeenCalledOnce()],
		[
			{ command: "select-all-loaded" },
			() => expect(getRendererActiveTab()?.selectedRowIds).toEqual([manifestRow.id, readmeRow.id]),
		],
		[
			{ command: "preview-object", key: "README.md" },
			() => expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("README.md"),
		],
		[{ command: "refresh-prefix", tab: makeState().tabs[0]! }, () => expect(api.listPrefix).toHaveBeenCalledOnce()],
		[
			{ command: "copy-selection", kind: "uri" },
			() => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/manifest.json"),
		],
	])("runs %o", async (command, expectEffect) => {
		runAppKeyboardShortcutCommand(command);

		await vi.waitFor(() => expectEffect());
	});
});
