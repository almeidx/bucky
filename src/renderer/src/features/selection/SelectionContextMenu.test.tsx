/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { MouseEventHandler } from "react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { CommandId } from "../../../../shared/commands.js";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import { type CommandContext, commandFacts, currentCommandContext } from "../../app/commandContext.js";
import { type ContextMenuState, contextMenuStore, showContextMenu } from "../../state/contextMenuStore.js";
import { objectMenu, openMenuWorkspace } from "../../state/contextMenuTestFixtures.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getObjectPage } from "../../state/objectPageStore.js";
import { STALE_CONTEXT_MENU_STATUS } from "../context-menu/contextMenuActionRunner.js";
import { SelectionContextMenu, selectionContextMenuAction, selectionMenuSections } from "./SelectionContextMenu.js";

describe("selection menu sections", () => {
	it("builds base selection and copy sections for prefix selections", () => {
		expect(sectionCommands([row("prefix:configs/", "prefix")])).toEqual([
			["open-folder-in-new-tab"],
			["download", "download-options", "move-selection", "copy-selection"],
			["copy-key", "copy-uri"],
			["calculate-folder-size"],
			["delete-selection"],
		]);
	});

	it("adds object-only actions for single non-prefix rows", () => {
		const rows = [row("object:manifest.json", "object")];

		expect(sectionCommands(rows)).toEqual([
			["download", "download-options", "move-selection", "copy-selection"],
			["copy-key", "copy-uri", "copy-public-url"],
			["preview-object", "edit-tags", "edit-metadata", "presign-object"],
			["delete-selection"],
		]);
		expect(sectionsFor(rows)[2]?.map(({ command, label }) => ({ command, label }))).toEqual([
			{ command: "preview-object", label: "Preview" },
			{ command: "edit-tags", label: "Edit Tags" },
			{ command: "edit-metadata", label: "Rewrite metadata" },
			{ command: "presign-object", label: "Create Presigned URL" },
		]);
	});

	it("exposes one pending download item and disables both download actions", () => {
		const sections = sectionsFor([row("object:manifest.json", "object")], { downloadPending: true });

		expect(
			sections[0]?.slice(0, 2).map(({ command, disabled, disabledReason, label, pending }) => ({
				command,
				disabled,
				disabledReason,
				label,
				pending,
			})),
		).toEqual([
			{ command: "download", label: "Download", disabled: true, disabledReason: "Preparing…", pending: true },
			{
				command: "download-options",
				label: "Download Options",
				disabled: true,
				disabledReason: undefined,
				pending: false,
			},
		]);
	});

	it("treats single folder markers as object-key actions", () => {
		const commands = sectionCommands([row("folder-marker:logs/", "folder-marker")]);

		expect(commands[2]).toEqual(["preview-object", "edit-tags", "edit-metadata", "presign-object"]);
		expect(commands[3]).toEqual(["delete-selection"]);
	});

	it("omits object-only and folder-size actions for multi-object selections", () => {
		expect(sectionCommands([row("object:manifest.json", "object"), row("object:README.md", "object")])).toEqual([
			["download", "download-options", "move-selection", "copy-selection"],
			["copy-key", "copy-uri"],
			["delete-selection"],
		]);
	});

	it("adds folder-size actions for multi-row selections containing prefixes", () => {
		const items = sectionsFor([
			row("prefix:configs/", "prefix"),
			row("object:manifest.json", "object"),
			row("prefix:volumes/", "prefix"),
		]);

		expect(items.map((section) => section.map((item) => item.command))).toEqual([
			["download", "download-options", "move-selection", "copy-selection"],
			["copy-key", "copy-uri"],
			["calculate-folder-size"],
			["delete-selection"],
		]);
		expect(items.flat().find((item) => item.command === "calculate-folder-size")?.label).toBe("Calculate Folder Sizes");
		expect(items.flat().find((item) => item.command === "copy-uri")?.disabledReason).toBe("Bucket required.");
	});

	it("lists the selection-wide commands for a menu that has let go of its rows", () => {
		expect(sectionCommands([])).toEqual([
			["download", "download-options", "move-selection", "copy-selection"],
			["copy-key", "copy-uri"],
			["delete-selection"],
		]);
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

	it.each<[CommandId, ContextMenuState, () => void]>([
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
			"move-selection",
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
			"copy-selection",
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
			"delete-selection",
			objectMenu(),
			() =>
				expect(getDialogState()).toMatchObject({
					kind: "confirm-delete",
					keys: [objectRow.key],
					source: objectMenu().source,
				}),
		],
		["copy-key", objectMenu(), () => expect(clipboardWrite).toHaveBeenCalledWith("logs/app.json")],
		["copy-uri", objectMenu(), () => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/logs/app.json")],
		[
			"copy-public-url",
			objectMenu(),
			() => expect(clipboardWrite).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/.*logs\/app\.json$/u)),
		],
		[
			"calculate-folder-size",
			prefixMenu,
			() => {
				expect(api.calculateFolderSize).toHaveBeenCalledTimes(2);
				expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/2026/" }));
				expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/archives/" }));
			},
		],
		[
			"open-folder-in-new-tab",
			{ ...objectMenu(), rows: [firstPrefixRow] },
			() => expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/2026/" })),
		],
		["preview-object", objectMenu(), () => expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json")],
		[
			"preview-object",
			{ ...objectMenu(), rows: [row("folder-marker:logs/", "folder-marker")] },
			() => expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/"),
		],
		[
			"edit-tags",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("tags");
			},
		],
		[
			"edit-metadata",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("metadata");
			},
		],
		[
			"presign-object",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("presign");
			},
		],
	])("runs %s for the rows and source the menu captured", async (command, menu, expectEffect) => {
		expect(sectionCommands(menu.rows).flat()).toContain(command);

		selectionContextMenuAction(command, menu)();

		await vi.waitFor(() => expectEffect());
	});

	it("reports a menu whose tab has moved on instead of acting", () => {
		openMenuWorkspace({ prefix: "archive/" });

		selectionContextMenuAction("delete-selection", objectMenu())();

		expect(getDialogState().kind).toBe("none");
		expect(getObjectPage().status).toBe(STALE_CONTEXT_MENU_STATUS);
	});

	it("does nothing without an open menu", () => {
		selectionContextMenuAction("delete-selection", undefined)();

		expect(getDialogState().kind).toBe("none");
	});
});

describe("SelectionContextMenu", () => {
	it("renders positioned menu chrome and suppresses nested menu gestures", () => {
		const onMouseDown = vi.fn<MouseEventHandler<HTMLDivElement>>();
		render(
			<div onMouseDown={onMouseDown} role="presentation">
				<SelectionContextMenu contextMenu={menuFor(row("prefix:configs/", "prefix"), { x: 96, y: 128 })} />
			</div>,
		);

		const menu = screen.getByRole("menu", { name: "Selection actions" });
		expect(menu.parentElement).toHaveStyle({ position: "fixed" });
		expect(menu.querySelectorAll('[data-slot="context-menu-group"]')).toHaveLength(5);
		expect(menu.querySelectorAll('[data-slot="context-menu-separator"]')).toHaveLength(4);
		expect(within(menu).getByRole("menuitem", { name: "Open in New Tab" })).toBeInTheDocument();
		expect(within(menu).getByRole("menuitem", { name: "Delete" })).toHaveAttribute("data-variant", "destructive");
		expect(within(menu).queryByRole("menuitem", { name: "Create Presigned URL" })).toBeNull();

		const nestedContextMenu = createEvent.contextMenu(menu);
		fireEvent(menu, nestedContextMenu);
		expect(nestedContextMenu.defaultPrevented).toBe(true);

		fireEvent.mouseDown(menu);
		expect(onMouseDown).not.toHaveBeenCalled();
	});

	it("closes before dispatching menu item actions", async () => {
		const api = openMenuWorkspace();
		const menu = openMenu();
		const order: string[] = [];
		vi.mocked(api.headObject).mockImplementation(async (_connectionId, _bucket, key) => {
			order.push(contextMenuStore.state.contextMenu ? "open" : "closed", `presign:${key}`);
			throw new Error("stop");
		});
		render(<SelectionContextMenu contextMenu={menu} />);

		await userEvent.click(screen.getByRole("menuitem", { name: "Create Presigned URL" }));

		await waitFor(() => expect(order).toEqual(["closed", "presign:manifest.json"]));
	});

	it("copies the public URL from the file context menu", async () => {
		openMenuWorkspace();
		const writeText = vi.fn<(text: string) => Promise<void>>(async () => undefined);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
		render(<SelectionContextMenu contextMenu={openMenu()} />);

		await userEvent.click(screen.getByRole("menuitem", { name: "Copy public URL" }));

		await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/manifest\.json$/u)));
	});

	it("requests dismissal from Escape", async () => {
		render(<SelectionContextMenu contextMenu={openMenu()} />);

		await waitFor(() => expect(screen.getByRole("menu")).toHaveFocus());
		await userEvent.keyboard("{Escape}");

		expect(contextMenuStore.state.contextMenu).toBeUndefined();
	});

	it("requests dismissal from an outside pointer interaction", async () => {
		const menu = openMenu();
		vi.useFakeTimers();
		try {
			render(<SelectionContextMenu contextMenu={menu} />);

			await act(async () => vi.advanceTimersByTimeAsync(0));
			expect(screen.getByRole("menu")).toBeInTheDocument();
			await act(async () => vi.advanceTimersByTimeAsync(500));
			fireEvent.pointerDown(document.body);
			fireEvent.mouseDown(document.body);
			fireEvent.click(document.body);

			expect(contextMenuStore.state.contextMenu).toBeUndefined();
		} finally {
			vi.clearAllTimers();
			vi.useRealTimers();
		}
	});
});

function menuFor(selectedRow: ObjectRow, position = { x: 24, y: 32 }): ContextMenuState {
	return { ...objectMenu(), ...position, rows: [selectedRow] };
}

/** Opens the selection menu for `manifest.json` in the store, as the layer would be showing it. */
function openMenu(): ContextMenuState {
	const menu = menuFor(row("object:manifest.json", "object"));
	showContextMenu(menu);
	return menu;
}

function row(id: string, type: RowType): ObjectRow {
	const key = id.slice(id.indexOf(":") + 1);
	return {
		displayName: key.replace(/\/$/u, "") || key,
		id,
		key,
		type,
	};
}

/** The menu's sections for `rows`, as a menu opened on them outside any bucket would list them. */
function sectionsFor(rows: ObjectRow[], patch: Partial<CommandContext> = {}) {
	return selectionMenuSections(commandFacts({ ...currentCommandContext(), rows, source: undefined, ...patch }));
}

function sectionCommands(rows: ObjectRow[]): CommandId[][] {
	return sectionsFor(rows).map((section) => section.map((item) => item.command));
}
