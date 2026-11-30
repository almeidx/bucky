/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { MouseEventHandler } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import { type ContextMenuState, contextMenuStore, showContextMenu } from "../../state/contextMenuStore.js";
import { objectMenu, openMenuWorkspace } from "./contextMenuTestFixtures.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";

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
