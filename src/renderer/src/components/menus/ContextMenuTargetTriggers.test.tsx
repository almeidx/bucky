/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, type Mock, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { contextMenuStore, showContextMenu } from "../../state/contextMenuStore.js";
import { getDialogState } from "../../state/dialogStore.js";
import { SidebarBucketList } from "../chrome/SidebarBucketList.js";
import { SidebarProvider } from "../ui/sidebar.js";
import { AppContextMenuLayer } from "./AppContextMenuLayer.js";
import { activeTab, bucket, bucketMenu, objectMenu, objectRow, openMenuWorkspace } from "./contextMenuTestFixtures.js";
import { SelectionContextMenuTrigger } from "./SelectionContextMenuTrigger.js";

let api: BuckyApi;
let clipboardWrite: Mock<(text: string) => Promise<void>>;
let openBucketInNewTab: Mock<(bucketName: string) => void>;

beforeEach(() => {
	clipboardWrite = vi.fn<(text: string) => Promise<void>>(async () => undefined);
	Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: clipboardWrite } });
	openBucketInNewTab = vi.fn<(bucketName: string) => void>();
	// The tab is on another bucket, so opening the fixture bucket is a visible change.
	api = openMenuWorkspace({ bucket: "elsewhere", prefix: "" });
});

describe("real context menu triggers", () => {
	it("exposes one stock pending state and suppresses duplicate primary activation", async () => {
		const pendingBucket = bucket();

		render(
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<SidebarProvider>
					<SidebarBucketList
						announceStatus
						buckets={[pendingBucket]}
						loading={false}
						rows={[
							{
								active: false,
								name: pendingBucket.name,
								opening: true,
								statusSummary: "",
							},
						]}
						onBucketFocus={vi.fn<(name: string) => void>()}
					/>
				</SidebarProvider>
			</AppContextMenuLayer>,
		);

		const trigger = screen.getByRole("button", { name: `Open bucket ${pendingBucket.name}` });
		expect(trigger).toHaveAttribute("aria-busy", "true");
		expect(trigger).toHaveAttribute("aria-disabled", "true");
		expect(trigger).toHaveAccessibleDescription("opening");
		expect(trigger.querySelector("[data-slot='spinner']")).toHaveAttribute("aria-hidden", "true");
		const status = screen.getByLabelText("Bucket status: opening");
		expect(status).toHaveTextContent("opening");
		expect(status).toHaveAttribute("aria-live", "polite");
		expect(status).toHaveAttribute("role", "status");

		await userEvent.click(trigger);
		expect(api.updateTab).not.toHaveBeenCalled();

		trigger.focus();
		await userEvent.keyboard("{Shift>}{F10}{/Shift}");
		await waitFor(() =>
			expect(screen.getByRole("menu", { name: `Bucket actions for ${pendingBucket.name}` })).toHaveFocus(),
		);
		await userEvent.keyboard("{ArrowDown}{Enter}");
		await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("opens selection actions at the row event and restores focus after Escape", async () => {
		const menu = { ...objectMenu(), triggerId: objectRow().id };
		const coordinates = vi.fn<(x: number, y: number) => void>();

		render(
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<div aria-label="Object list" role="grid" tabIndex={0}>
					<table>
						<tbody>
							<SelectionContextMenuTrigger
								triggerId={menu.triggerId}
								trigger={
									<tr
										onContextMenu={(event) => {
											coordinates(event.clientX, event.clientY);
											showContextMenu({
												...menu,
												x: event.clientX,
												y: event.clientY,
											});
										}}
									>
										<td>Object row</td>
									</tr>
								}
							/>
						</tbody>
					</table>
				</div>
			</AppContextMenuLayer>,
		);

		const grid = screen.getByRole("grid", { name: "Object list" });
		const trigger = screen.getByRole("row", { name: "Object row" });
		grid.focus();
		fireEvent.contextMenu(trigger, { clientX: 96, clientY: 128 });

		expect(coordinates).toHaveBeenCalledWith(96, 128);
		await waitFor(() => expect(screen.getByRole("menu")).toHaveFocus());
		await userEvent.keyboard("{Escape}");

		await waitFor(() => expect(grid).toHaveFocus());
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("runs selection actions and restores the actual trigger after keyboard activation", async () => {
		openMenuWorkspace();
		const menu = { ...objectMenu(), triggerId: objectRow().id };

		render(
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<SelectionContextMenuTrigger
					triggerId={menu.triggerId}
					trigger={
						<button onContextMenu={() => showContextMenu(menu)} type="button">
							Object row
						</button>
					}
				/>
			</AppContextMenuLayer>,
		);

		const trigger = screen.getByRole("button", { name: "Object row" });
		trigger.focus();
		fireEvent.contextMenu(trigger, { clientX: 24, clientY: 48 });
		const action = await screen.findByRole("menuitem", { name: "Copy Keys" });
		action.focus();
		await userEvent.keyboard("{Enter}");

		await waitFor(() => expect(clipboardWrite).toHaveBeenCalledWith(menu.rows[0]!.key));
		await waitFor(() => expect(trigger).toHaveFocus());
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("opens bucket actions from both keyboard shortcuts and restores the exact trigger", async () => {
		const menu = { ...bucketMenu(), triggerId: bucket().name };

		render(
			<>
				<button type="button">Elsewhere</button>
				<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
					<SidebarProvider>
						<SidebarBucketList
							buckets={[menu.bucket]}
							loading={false}
							rows={[
								{
									active: false,
									name: menu.bucket.name,
									statusSummary: "",
								},
							]}
							onBucketFocus={vi.fn<(name: string) => void>()}
						/>
					</SidebarProvider>
				</AppContextMenuLayer>
			</>,
		);

		const trigger = screen.getByRole("button", { name: `Open bucket ${menu.bucket.name}` });
		screen.getByRole("button", { name: "Elsewhere" }).focus();
		fireEvent.contextMenu(trigger, { clientX: 32, clientY: 64 });
		expect(trigger).toHaveAttribute("aria-haspopup", "menu");
		expect(trigger).toHaveAttribute("aria-expanded", "true");
		expect(trigger).toHaveAttribute("data-active");
		await waitFor(() => expect(screen.getByRole("menu")).toHaveFocus());
		await userEvent.keyboard("{Escape}");

		await waitFor(() => expect(trigger).toHaveFocus());
		expect(trigger).toHaveAttribute("aria-expanded", "false");
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it.each([
		["ContextMenu", false],
		["F10", true],
	])("opens target-owned bucket actions with %s", async (key, shiftKey) => {
		const menu = { ...bucketMenu(), triggerId: bucket().name };

		render(
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<SidebarProvider>
					<SidebarBucketList
						buckets={[menu.bucket]}
						loading={false}
						rows={[{ active: false, name: menu.bucket.name, statusSummary: "" }]}
						onBucketFocus={vi.fn<(name: string) => void>()}
					/>
				</SidebarProvider>
			</AppContextMenuLayer>,
		);

		const trigger = screen.getByRole("button", { name: `Open bucket ${menu.bucket.name}` });
		expect(trigger).toHaveAttribute("aria-keyshortcuts", "Shift+F10");
		vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
			bottom: 80,
			height: 32,
			left: 40,
			right: 240,
			top: 48,
			width: 200,
			x: 40,
			y: 48,
			toJSON: () => undefined,
		});
		trigger.focus();
		fireEvent.keyDown(trigger, { key, shiftKey });

		expect(contextMenuStore.state.bucketContextMenu).toMatchObject({ x: 64, y: 64 });
		const renderedMenu = await screen.findByRole("menu", {
			name: `Bucket actions for ${menu.bucket.name}`,
		});
		expect(renderedMenu).toHaveFocus();
		await userEvent.keyboard("{ArrowDown}");
		expect(screen.getByRole("menuitem", { name: "Open Bucket" })).toHaveFocus();
		await userEvent.keyboard("{Enter}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: menu.bucket.name })),
		);
	});

	it("runs Open in New Tab through the bound action and restores the trigger", async () => {
		const menu = { ...bucketMenu(), triggerId: bucket().name };

		render(
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<SidebarProvider>
					<SidebarBucketList
						buckets={[menu.bucket]}
						loading={false}
						rows={[{ active: false, name: menu.bucket.name, statusSummary: "" }]}
						onBucketFocus={vi.fn<(name: string) => void>()}
					/>
				</SidebarProvider>
			</AppContextMenuLayer>,
		);

		const trigger = screen.getByRole("button", { name: `Open bucket ${menu.bucket.name}` });
		trigger.focus();
		fireEvent.keyDown(trigger, { key: "ContextMenu" });
		const openNewTab = await screen.findByRole("menuitem", { name: "Open in New Tab" });
		openNewTab.focus();
		await userEvent.keyboard("{Enter}");

		expect(openBucketInNewTab).toHaveBeenCalledWith(menu.bucket.name);
		await waitFor(() => expect(trigger).toHaveFocus());
	});

	it("closes trigger-owned bucket state when the owning row unmounts", async () => {
		const menu = { ...bucketMenu(), triggerId: bucket().name };
		const sidebar = (buckets = [menu.bucket]) => (
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<SidebarProvider>
					<SidebarBucketList
						buckets={buckets}
						loading={false}
						rows={buckets.map((item) => ({
							active: false,
							name: item.name,
							statusSummary: "",
						}))}
						onBucketFocus={vi.fn<(name: string) => void>()}
					/>
				</SidebarProvider>
			</AppContextMenuLayer>
		);
		const view = render(sidebar());

		fireEvent.contextMenu(screen.getByRole("button", { name: `Open bucket ${menu.bucket.name}` }), {
			clientX: 32,
			clientY: 64,
		});
		await screen.findByRole("menu", { name: `Bucket actions for ${menu.bucket.name}` });

		view.rerender(sidebar([]));

		await waitFor(() => expect(contextMenuStore.state.bucketContextMenu).toBeUndefined());
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});

	it("exposes remote deletion and local pin removal through visible keyboard menus", async () => {
		const remote = bucket();
		const local = {
			...bucket(),
			manuallyPinned: true,
			name: "manual-archive",
			status: "unverified" as const,
		};
		const tab = activeTab();

		render(
			<AppContextMenuLayer openBucketInNewTab={openBucketInNewTab}>
				<SidebarProvider>
					<SidebarBucketList
						buckets={[remote, local]}
						loading={false}
						rows={[remote, local].map((item) => ({
							active: false,
							name: item.name,
							statusSummary: "",
						}))}
						onBucketFocus={vi.fn<(name: string) => void>()}
					/>
				</SidebarProvider>
			</AppContextMenuLayer>,
		);

		const remoteActions = screen.getByRole("button", {
			name: "Actions for bucket example-backups",
		});
		remoteActions.focus();
		await userEvent.keyboard("{Enter}");
		const deleteItem = await screen.findByRole("menuitem", { name: "Delete Bucket" });
		expect(deleteItem).toHaveAttribute("data-variant", "destructive");
		await userEvent.click(deleteItem);
		expect(getDialogState()).toMatchObject({
			kind: "confirm-delete-bucket",
			bucket: remote,
			source: { connectionId: tab.connectionId, tabId: tab.id },
		});

		await userEvent.click(screen.getByRole("button", { name: "Actions for bucket manual-archive" }));
		const removeItem = await screen.findByRole("menuitem", { name: "Remove Pinned Bucket" });
		expect(removeItem).toHaveAttribute("data-variant", "default");
	});
});
