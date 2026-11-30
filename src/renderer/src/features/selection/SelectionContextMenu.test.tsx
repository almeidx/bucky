/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { MouseEventHandler } from "react";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import { type ContextMenuState, contextMenuStore, showContextMenu } from "../../state/contextMenuStore.js";
import { objectMenu, openMenuWorkspace } from "../../state/contextMenuTestFixtures.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getObjectPage } from "../../state/objectPageStore.js";
import { setDownloadAttempt } from "../../state/requestLifecycleStore.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";

describe("selection menu items", () => {
	const object = row("object:manifest.json", "object");
	const transferItems = ["Download", "Download Options", "Move selection", "Copy selection"];
	const copyItems = ["Copy Keys", "Copy S3 URIs"];
	const objectItems = ["Preview", "Edit Tags", "Rewrite metadata", "Create Presigned URL"];

	it.each<{ name: string; rows: ObjectRow[]; sections: string[][] }>([
		{
			name: "a single folder",
			rows: [row("prefix:configs/", "prefix")],
			sections: [["Open in New Tab"], transferItems, copyItems, ["Calculate Folder Size"], ["Delete"]],
		},
		{
			name: "a single object",
			rows: [object],
			sections: [transferItems, [...copyItems, "Copy public URL"], objectItems, ["Delete"]],
		},
		{
			name: "a single folder marker, which is an object key",
			rows: [row("folder-marker:logs/", "folder-marker")],
			sections: [transferItems, [...copyItems, "Copy public URL"], objectItems, ["Delete"]],
		},
		{
			name: "several objects",
			rows: [object, row("object:README.md", "object")],
			sections: [transferItems, copyItems, ["Delete"]],
		},
		{
			name: "a mixed selection containing folders",
			rows: [row("prefix:configs/", "prefix"), object, row("prefix:volumes/", "prefix")],
			sections: [transferItems, copyItems, ["Calculate Folder Sizes"], ["Delete"]],
		},
	])("lists the actions that apply to $name", ({ rows, sections }) => {
		openMenuWorkspace();
		render(<SelectionContextMenu contextMenu={{ ...objectMenu(), rows }} />);

		expect(menuSections()).toEqual(sections);
		expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveAttribute("data-variant", "destructive");
	});

	it("shows a download being prepared and disables both download items", () => {
		openMenuWorkspace();
		setDownloadAttempt({ requestId: 1, phase: "checking-target" });
		render(<SelectionContextMenu contextMenu={{ ...objectMenu(), rows: [object] }} />);

		const download = screen.getByRole("menuitem", { name: /^Download\s*Preparing…$/u });
		expect(download).toHaveAttribute("aria-busy", "true");
		expect(download).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("menuitem", { name: "Download Options" })).toHaveAttribute("aria-disabled", "true");
	});
});

describe("selection menu actions", () => {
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

	it.each<[string, ContextMenuState, () => void]>([
		["Download", objectMenu(), () => expect(api.startDownload).toHaveBeenCalledOnce()],
		[
			"Download Options",
			objectMenu(),
			() => {
				expect(getDialogState().kind).toBe("download");
				expect(api.startDownload).not.toHaveBeenCalled();
			},
		],
		[
			"Move selection",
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
			"Copy selection",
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
			"Delete",
			objectMenu(),
			() =>
				expect(getDialogState()).toMatchObject({
					kind: "confirm-delete",
					keys: [objectRow.key],
					source: objectMenu().source,
				}),
		],
		["Copy Keys", objectMenu(), () => expect(clipboardWrite).toHaveBeenCalledWith("logs/app.json")],
		[
			"Copy S3 URIs",
			objectMenu(),
			() => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/logs/app.json"),
		],
		[
			"Copy public URL",
			objectMenu(),
			() => expect(clipboardWrite).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/.*logs\/app\.json$/u)),
		],
		[
			"Calculate Folder Sizes",
			prefixMenu,
			() => {
				expect(api.calculateFolderSize).toHaveBeenCalledTimes(2);
				expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/2026/" }));
				expect(api.calculateFolderSize).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/archives/" }));
			},
		],
		[
			"Open in New Tab",
			{ ...objectMenu(), rows: [firstPrefixRow] },
			() => expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ prefix: "logs/2026/" })),
		],
		["Preview", objectMenu(), () => expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json")],
		[
			"Preview",
			{ ...objectMenu(), rows: [row("folder-marker:logs/", "folder-marker")] },
			() => expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/"),
		],
		[
			"Edit Tags",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("tags");
			},
		],
		[
			"Rewrite metadata",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("metadata");
			},
		],
		[
			"Create Presigned URL",
			objectMenu(),
			() => {
				expect(vi.mocked(api.headObject).mock.lastCall?.[2]).toBe("logs/app.json");
				expect(getDialogState().kind).toBe("presign");
			},
		],
	])("%s acts on the rows and source the menu captured", async (item, menu, expectEffect) => {
		render(<SelectionContextMenu contextMenu={menu} />);

		await userEvent.click(screen.getByRole("menuitem", { name: item }));

		await vi.waitFor(() => expectEffect());
	});

	it("reports a menu whose tab has moved on instead of acting", async () => {
		render(<SelectionContextMenu contextMenu={objectMenu()} />);
		act(() => void openMenuWorkspace({ prefix: "archive/" }));

		await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));

		expect(getDialogState().kind).toBe("none");
		expect(getObjectPage().status).toBe("Context menu selection changed. Open the menu again to act on items.");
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

/** The labels of the open menu's items, one list per separated group. */
function menuSections(): string[][] {
	return Array.from(
		screen.getByRole("menu").querySelectorAll<HTMLElement>('[data-slot="context-menu-group"]'),
		(group) =>
			within(group)
				.getAllByRole("menuitem")
				.map((item) => item.textContent ?? ""),
	);
}
