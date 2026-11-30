/* @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import type { ContextMenuState } from "../../state/contextMenuStore.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getObjectPage } from "../../state/objectPageStore.js";
import { STALE_CONTEXT_MENU_STATUS } from "./contextMenuActionRunner.js";
import { objectMenu, openMenuWorkspace } from "./contextMenuTestFixtures.js";
import {
	buildSelectionContextMenuModel,
	selectionContextMenuAction,
	type SelectionContextMenuItem,
} from "./selectionContextMenuModel.js";

describe("selectionContextMenuModel", () => {
	it("builds base selection and copy sections for prefix selections", () => {
		expect(sectionIds(buildSelectionContextMenuModel([row("prefix:configs/", "prefix")]))).toEqual([
			["open-new-tab"],
			["download", "download-options", "rename", "copy-remote"],
			["copy-keys", "copy-uris"],
			["calculate-size"],
			["delete"],
		]);
	});

	it("adds object-only actions for single non-prefix rows", () => {
		const model = buildSelectionContextMenuModel([row("object:manifest.json", "object")]);

		expect(model.singleObject?.key).toBe("manifest.json");
		expect(sectionIds(model)).toEqual([
			["download", "download-options", "rename", "copy-remote"],
			["copy-keys", "copy-uris", "copy-public-url"],
			["preview", "tags", "metadata", "presign"],
			["delete"],
		]);
		expect(model.sections[2]).toEqual([
			{ id: "preview", label: "Preview", objectKey: "manifest.json" },
			{ id: "tags", label: "Edit Tags", objectKey: "manifest.json" },
			{ id: "metadata", label: "Rewrite metadata", objectKey: "manifest.json" },
			{ id: "presign", label: "Create Presigned URL", objectKey: "manifest.json" },
		]);
	});

	it("exposes one pending download item and disables both download actions", () => {
		const model = buildSelectionContextMenuModel([row("object:manifest.json", "object")], {
			downloadPending: true,
		});

		expect(model.sections[0]?.slice(0, 2)).toEqual([
			{ id: "download", label: "Download", disabledReason: "Preparing…", pending: true },
			{ id: "download-options", label: "Download Options", disabled: true },
		]);
	});

	it("treats single folder markers as object-key actions", () => {
		const model = buildSelectionContextMenuModel([row("folder-marker:logs/", "folder-marker")]);

		expect(model.singleObject?.key).toBe("logs/");
		expect(sectionIds(model)[2]).toEqual(["preview", "tags", "metadata", "presign"]);
		expect(sectionIds(model)[3]).toEqual(["delete"]);
	});

	it("omits object-only and folder-size actions for multi-object selections", () => {
		const model = buildSelectionContextMenuModel([
			row("object:manifest.json", "object"),
			row("object:README.md", "object"),
		]);

		expect(model.singleObject).toBeUndefined();
		expect(sectionIds(model)).toEqual([
			["download", "download-options", "rename", "copy-remote"],
			["copy-keys", "copy-uris"],
			["delete"],
		]);
	});

	it("adds folder-size actions for multi-row selections containing prefixes", () => {
		const model = buildSelectionContextMenuModel([
			row("prefix:configs/", "prefix"),
			row("object:manifest.json", "object"),
			row("prefix:volumes/", "prefix"),
		]);

		expect(model.singleObject).toBeUndefined();
		expect(sectionIds(model)).toEqual([
			["download", "download-options", "rename", "copy-remote"],
			["copy-keys", "copy-uris"],
			["calculate-size"],
			["delete"],
		]);
		expect(itemsFromModel(model).find((item) => item.id === "calculate-size")?.label).toBe("Calculate Folder Sizes");
		expect(itemsFromModel(model).find((item) => item.id === "copy-uris")?.disabledReason).toBe("Bucket required.");
	});
});

describe("selectionContextMenuAction", () => {
	let api: BuckyApi;
	let clipboardWrite: Mock<(text: string) => Promise<void>>;

	beforeEach(() => {
		clipboardWrite = vi.fn<(text: string) => Promise<void>>(async () => undefined);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
		// Nothing is selected in the tab: every row an item acts on comes from the menu.
		api = openMenuWorkspace();
	});

	const objectRow = objectMenu().rows[0]!;
	const firstPrefixRow = row("prefix:logs/2026/", "prefix");
	const secondPrefixRow = row("prefix:logs/archives/", "prefix");
	const prefixMenu: ContextMenuState = { ...objectMenu(), rows: [firstPrefixRow, objectRow, secondPrefixRow] };

	it.each<[SelectionContextMenuItem["id"], ContextMenuState, () => void]>([
		["download", objectMenu(), () => expect(api.startDownload).toHaveBeenCalledOnce()],
		[
			"download-options",
			objectMenu(),
			() => {
				expect(getDialogState().kind).toBe("download");
				expect(api.startDownload).not.toHaveBeenCalled();
			},
		],
		[
			"rename",
			objectMenu(),
			() =>
				expect(getDialogState()).toMatchObject({
					kind: "rename",
					operation: "move",
					rows: [objectRow],
					source: objectMenu().source,
				}),
		],
		[
			"copy-remote",
			objectMenu(),
			() =>
				expect(getDialogState()).toMatchObject({
					kind: "rename",
					operation: "copy",
					rows: [objectRow],
					source: objectMenu().source,
				}),
		],
		[
			"delete",
			objectMenu(),
			() =>
				expect(getDialogState()).toMatchObject({
					kind: "confirm-delete",
					keys: [objectRow.key],
					source: objectMenu().source,
				}),
		],
		["copy-keys", objectMenu(), () => expect(clipboardWrite).toHaveBeenCalledWith("logs/app.json")],
		[
			"copy-uris",
			objectMenu(),
			() => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/logs/app.json"),
		],
		[
			"copy-public-url",
			objectMenu(),
			() => expect(clipboardWrite).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/.*logs\/app\.json$/u)),
		],
		[
			"calculate-size",
			prefixMenu,
			() => {
				expect(api.calculateFolderSize).toHaveBeenCalledTimes(2);
				expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/2026/" }));
				expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/archives/" }));
			},
		],
		[
			"open-new-tab",
			{ ...objectMenu(), rows: [firstPrefixRow] },
			() => expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/2026/" })),
		],
		["preview", objectMenu(), () => expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json")],
		[
			"tags",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("tags");
			},
		],
		[
			"metadata",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("metadata");
			},
		],
		[
			"presign",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("presign");
			},
		],
	])("runs %s for the rows and source the menu captured", async (id, menu, expectEffect) => {
		const item = items(menu.rows).find((candidate) => candidate.id === id);
		expect(item).toBeDefined();

		selectionContextMenuAction(item!, menu)();

		await vi.waitFor(() => expectEffect());
	});

	it("reports a menu whose tab has moved on instead of acting", () => {
		openMenuWorkspace({ prefix: "archive/" });
		const menu = objectMenu();

		selectionContextMenuAction(
			items(menu.rows).find((item) => item.id === "delete")!,
			menu,
		)();

		expect(getDialogState().kind).toBe("none");
		expect(getObjectPage().status).toBe(STALE_CONTEXT_MENU_STATUS);
	});

	it("does nothing without an open menu", () => {
		selectionContextMenuAction({ id: "delete", label: "Delete" }, undefined)();

		expect(getDialogState().kind).toBe("none");
	});
});

function row(id: string, type: RowType): ObjectRow {
	const key = id.slice(id.indexOf(":") + 1);
	return {
		displayName: key.replace(/\/$/u, "") || key,
		id,
		key,
		type,
	};
}

function sectionIds(model: ReturnType<typeof buildSelectionContextMenuModel>): string[][] {
	return model.sections.map((section) => section.map((item) => item.id));
}

function items(selectedRows: readonly ObjectRow[]): SelectionContextMenuItem[] {
	return buildSelectionContextMenuModel(selectedRows).sections.flat();
}

function itemsFromModel(model: ReturnType<typeof buildSelectionContextMenuModel>): SelectionContextMenuItem[] {
	return model.sections.flat();
}
