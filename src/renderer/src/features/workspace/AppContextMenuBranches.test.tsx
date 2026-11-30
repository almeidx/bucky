/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import {
	contextMenuStore,
	showBucketContextMenu,
	showContextMenu,
	showWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import { bucketMenu, objectMenu, openMenuWorkspace } from "../../state/contextMenuTestFixtures.js";
import { getDialogState } from "../../state/dialogStore.js";
import { AppContextMenuLayer } from "./AppContextMenuLayer.js";

describe("AppContextMenuLayer branches", () => {
	let clipboardWrite: Mock<(text: string) => Promise<void>>;

	beforeEach(() => {
		clipboardWrite = vi.fn<(text: string) => Promise<void>>(async () => undefined);
		Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
		openMenuWorkspace();
	});

	it("renders the selection menu for the menu in the store and acts on its rows", async () => {
		const menu = objectMenu();
		showContextMenu(menu);

		render(<AppContextMenuLayer />);

		const renderedMenu = screen.getByRole("menu", { name: "Selection actions" });
		expect(within(renderedMenu).getByRole("menuitem", { name: "Delete" })).toHaveAttribute(
			"data-variant",
			"destructive",
		);
		expect(within(renderedMenu).queryByRole("menuitem", { name: "New Folder" })).toBeNull();
		await userEvent.click(within(renderedMenu).getByRole("menuitem", { name: "Copy S3 URIs" }));

		expect(contextMenuStore.state.contextMenu).toBeUndefined();
		await waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith("s3://example-backups/logs/app.json"));
	});

	it("renders distinct empty-workspace creation actions against the captured source", async () => {
		const menu = { x: 120, y: 80, source: objectMenu().source };
		showWorkspaceContextMenu(menu);

		render(<AppContextMenuLayer />);

		const renderedMenu = screen.getByRole("menu", { name: "Empty file list actions" });
		expect(within(renderedMenu).queryByRole("menuitem", { name: "Delete" })).toBeNull();
		await userEvent.click(within(renderedMenu).getByRole("menuitem", { name: "New Folder" }));

		expect(contextMenuStore.state.workspaceContextMenu).toBeUndefined();
		await waitFor(() =>
			expect(getDialogState()).toMatchObject({ kind: "create-object", objectKind: "folder", source: menu.source }),
		);
	});

	it("renders the bucket menu for the menu in the store and acts on its bucket", async () => {
		const menu = bucketMenu();
		showBucketContextMenu(menu);

		render(<AppContextMenuLayer />);

		const renderedMenu = screen.getByRole("menu", {
			name: `Bucket actions for ${menu.bucket.name}`,
		});
		expect(within(renderedMenu).getByRole("menuitem", { name: "Delete Bucket" })).toHaveAttribute(
			"data-variant",
			"destructive",
		);
		await userEvent.click(within(renderedMenu).getByRole("menuitem", { name: "Copy Bucket Name" }));

		expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
		await waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith(menu.bucket.name));
	});
});
