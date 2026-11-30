/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within, act } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	expectPreviewOverlay,
	installAppTestHooks,
	nextTick,
	renderWithMockApi,
	selectManifest,
	makeSnapshot,
	makeState,
} from "../../../test/appTestHarness.js";

type SnapshotCallback = (snapshot: RendererSnapshot) => void;
type SnapshotChanged = (callback: SnapshotCallback) => () => void;

async function renderFocusedObjectList(options: { clearPreview?: boolean } = {}) {
	const { api } = await renderWithMockApi();
	const user = userEvent.setup();
	await screen.findByText("manifest.json");
	vi.mocked(api.updateTab).mockClear();
	vi.mocked(api.headObject).mockClear();
	if (options.clearPreview) {
		vi.mocked(api.preview).mockClear();
	}
	const objectList = screen.getByLabelText("Object list");
	objectList.focus();
	return { api, objectList, user };
}

async function renderSnapshotBackedObjectList() {
	let pushSnapshot: SnapshotCallback | undefined;
	const { api } = await renderWithMockApi({
		api: {
			onSnapshotChanged: vi.fn<SnapshotChanged>((callback) => {
				pushSnapshot = callback;
				return () => undefined;
			}),
		},
	});
	const user = userEvent.setup();

	await screen.findByText("manifest.json");
	vi.mocked(api.updateTab).mockClear();
	await waitFor(() => expect(pushSnapshot).toBeDefined());
	const objectList = screen.getByLabelText("Object list");

	function pushRestoredSelection(selectedKeys: string[], selectedRowIds: string[]): void {
		act(() => {
			pushSnapshot?.(
				makeSnapshot(
					makeState({
						loaded: true,
						selectedKeys,
						selectedRowIds,
					}),
				),
			);
		});
	}

	async function expectRowSelected(name: string): Promise<void> {
		await waitFor(() => expect(objectListRow(objectList, name)).toHaveAttribute("aria-selected", "true"));
	}

	return {
		api,
		expectRowSelected,
		objectList,
		pushRestoredSelection,
		user,
	};
}

function objectListRow(objectList: HTMLElement, name: string): HTMLTableRowElement {
	const row = within(objectList).getByRole("rowheader", { name }).closest("tr");
	expect(row).toBeInstanceOf(HTMLTableRowElement);
	return row as HTMLTableRowElement;
}

function objectListCell(row: HTMLTableRowElement, columnIndex = 1): HTMLTableCellElement {
	const cell = row.querySelector<HTMLTableCellElement>(`[aria-colindex="${columnIndex}"]`);
	expect(cell).toBeInstanceOf(HTMLTableCellElement);
	return cell as HTMLTableCellElement;
}

installAppTestHooks();

describe("object list keyboard row navigation", () => {
	it("supports keyboard row navigation and range selection in the object list", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();
		expect(objectList).toHaveFocus();
		const configsRow = objectListRow(objectList, "configs");
		await waitFor(() => expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id));
		expect(configsRow).toHaveAttribute("data-active-row", "true");
		expect(objectListCell(configsRow)).toHaveAttribute("data-active-cell", "true");
		expect(configsRow).toHaveAttribute("aria-selected", "false");

		await user.keyboard("{ArrowDown}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["manifest.json"],
					selectedRowIds: ["object:manifest.json"],
				}),
			),
		);
		const manifestRow = objectListRow(objectList, "manifest.json");
		expect(configsRow).toHaveAttribute("aria-rowindex", "2");
		expect(configsRow).toHaveAttribute("aria-selected", "false");
		expect(within(configsRow).getByRole("gridcell", { name: "Prefix" })).toHaveAttribute("aria-colindex", "2");
		expect(manifestRow).toHaveAttribute("aria-rowindex", "3");
		expect(manifestRow).toHaveAttribute("aria-selected", "true");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow).id);
		await waitFor(() =>
			expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", false),
		);
		expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

		await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["manifest.json", "README.md"],
					selectedRowIds: ["object:manifest.json", "object:README.md"],
				}),
			),
		);
		expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();
		const announcedSelection = within(screen.getByLabelText("Browser status")).getByText("2 selected");
		expect(announcedSelection).toHaveAttribute("aria-atomic", "true");
		expect(announcedSelection).toHaveAttribute("aria-live", "polite");
		expect(screen.getByText("2 objects")).toBeInTheDocument();
		expect(api.headObject).toHaveBeenCalledTimes(1);
	});

	it("supports reverse row navigation, enter, and keyboard context menu", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();

		await user.keyboard("{End}");
		await user.keyboard("{ArrowUp}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ selectedKeys: ["manifest.json"] })),
		);
		await waitFor(() =>
			expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", false),
		);

		vi.mocked(api.headObject).mockClear();
		await user.keyboard("{Enter}");

		expect(await screen.findByRole("dialog", { name: "manifest.json" })).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Close preview" }));

		objectList.focus();
		fireEvent.keyDown(objectList, { key: "ContextMenu" });

		expect(await screen.findByRole("menu", { name: "Selection actions" })).toBeInTheDocument();
		expect(screen.getByRole("menuitem", { name: "Preview" })).toBeInTheDocument();
	});

	it("starts keyboard range selection from the initial first-row anchor", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();

		await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["configs/", "manifest.json"],
					selectedRowIds: ["prefix:configs/", "object:manifest.json"],
				}),
			),
		);
		const configsRow = objectListRow(objectList, "configs");
		const manifestRow = objectListRow(objectList, "manifest.json");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow).id);
		expect(configsRow).toHaveAttribute("aria-selected", "true");
		expect(manifestRow).toHaveAttribute("aria-selected", "true");
	});

	it("continues keyboard navigation after a pointer selects a row", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		const objectList = await screen.findByRole("grid", { name: "Object list" });

		await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));
		expect(objectList).toHaveFocus();

		await user.keyboard("{ArrowDown}");
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["README.md"],
					selectedRowIds: ["object:README.md"],
				}),
			),
		);
	});

	it("keeps the range anchor on the same row after sorting", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		const objectList = await screen.findByRole("grid", { name: "Object list" });

		await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));
		await user.click(screen.getByRole("button", { name: "Sort by Name, ascending" }));
		await waitFor(() => expect(screen.getByRole("button", { name: "Sort by Name, descending" })).toBeInTheDocument());
		await user.click(screen.getByRole("button", { name: "Sort by Name, descending" }));
		await waitFor(() => expect(screen.getByRole("button", { name: "Sort by Name, ascending" })).toBeInTheDocument());
		vi.mocked(api.updateTab).mockClear();
		objectList.focus();

		await user.keyboard("{Shift>}{ArrowUp}{/Shift}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["README.md", "manifest.json"],
					selectedRowIds: ["object:README.md", "object:manifest.json"],
				}),
			),
		);
		expect(objectListRow(objectList, "configs")).toHaveAttribute("aria-selected", "false");
	});

	it("supports first, last, and viewport-page keyboard jumps", async () => {
		const { objectList, user } = await renderFocusedObjectList();
		const configsRow = objectListRow(objectList, "configs");
		const readmeRow = objectListRow(objectList, "README.md");

		await user.keyboard("{End}");
		await waitFor(() => expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(readmeRow).id));

		await user.keyboard("{Home}");
		await waitFor(() => expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id));

		await user.keyboard("{PageDown}");
		await waitFor(() => expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(readmeRow).id));

		await user.keyboard("{PageUp}");
		await waitFor(() => expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id));
	});

	it("moves between visible cells without changing selection and preserves the column by row", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();
		const configsRow = objectListRow(objectList, "configs");
		const configsNameCell = objectListCell(configsRow);
		const configsTypeCell = objectListCell(configsRow, 2);

		await waitFor(() => expect(objectList).toHaveAttribute("aria-activedescendant", configsNameCell.id));
		await user.keyboard("{ArrowRight}");

		expect(objectList).toHaveAttribute("aria-activedescendant", configsTypeCell.id);
		expect(configsTypeCell).toHaveAttribute("data-active-cell", "true");
		expect(configsRow).toHaveAttribute("aria-selected", "false");
		expect(api.updateTab).not.toHaveBeenCalled();

		await user.keyboard("{ArrowDown}");
		await waitFor(() =>
			expect(objectList).toHaveAttribute(
				"aria-activedescendant",
				objectListCell(objectListRow(objectList, "manifest.json"), 2).id,
			),
		);
		const manifestRow = objectListRow(objectList, "manifest.json");

		await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow, 4).id);

		await user.keyboard("{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow).id);
	});

	it("keeps arrow keys on sort controls outside the row-navigation grid", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();
		const sortButton = screen.getByRole("button", { name: "Sort by Name, ascending" });
		expect(objectList).not.toContainElement(sortButton);
		sortButton.focus();
		expect(sortButton).toHaveFocus();

		await user.keyboard("{ArrowDown}");

		expect(sortButton).toHaveFocus();
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(objectList).not.toHaveAttribute("aria-activedescendant");
	});
});

describe("object list keyboard context menu", () => {
	it("opens the object-list context menu with Shift-F10 when no row is selected", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();

		fireEvent.keyDown(objectList, { key: "F10", shiftKey: true });

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ selectedKeys: ["configs/"] })),
		);
		expect(await screen.findByRole("menu", { name: "Selection actions" })).toBeInTheDocument();
		expect(screen.getByRole("menuitem", { name: "Copy S3 URIs" })).toBeInTheDocument();
		expect(screen.queryByRole("menuitem", { name: "Preview" })).not.toBeInTheDocument();

		await user.keyboard("{Escape}");

		await waitFor(() => expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument());
	});

	it("opens the keyboard context menu from restored row selection", async () => {
		const { api, expectRowSelected, objectList, pushRestoredSelection, user } = await renderSnapshotBackedObjectList();
		const writeText = vi.spyOn(navigator.clipboard, "writeText");

		pushRestoredSelection(["README.md"], ["object:README.md"]);
		await expectRowSelected("README.md");

		objectList.focus();
		fireEvent.keyDown(objectList, { key: "ContextMenu" });

		const menu = await screen.findByRole("menu", { name: "Selection actions" });
		await user.click(within(menu).getByRole("menuitem", { name: "Copy Keys" }));

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(writeText).toHaveBeenLastCalledWith("README.md");
		await waitFor(() => expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument());
	});

	it("extends restored row selection from the restored row with Shift-arrow", async () => {
		const { api, expectRowSelected, objectList, pushRestoredSelection, user } = await renderSnapshotBackedObjectList();

		pushRestoredSelection(["manifest.json"], ["object:manifest.json"]);
		await expectRowSelected("manifest.json");

		objectList.focus();
		await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["manifest.json", "README.md"],
					selectedRowIds: ["object:manifest.json", "object:README.md"],
				}),
			),
		);
		expect(objectList).toHaveAttribute(
			"aria-activedescendant",
			objectListCell(objectListRow(objectList, "README.md")).id,
		);
	});
});

describe("object list keyboard guards", () => {
	it("does not select a prefix when Space has no previewable row", async () => {
		const { api, objectList, user } = await renderFocusedObjectList({ clearPreview: true });

		await user.keyboard(" ");

		expect(api.updateTab).not.toHaveBeenCalled();
		const configsRow = objectListRow(objectList, "configs");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id);
		expect(configsRow).toHaveAttribute("aria-selected", "false");
		expect(api.headObject).not.toHaveBeenCalled();
		expect(api.preview).not.toHaveBeenCalled();
	});

	it("does not intercept Space when the object list has no active preview target", async () => {
		const { api } = await renderWithMockApi();
		await screen.findByText("manifest.json");
		vi.mocked(api.headObject).mockClear();
		vi.mocked(api.preview).mockClear();

		const handled = fireEvent.keyDown(document.body, { key: " " });

		expect(handled).toBe(true);
		expect(api.headObject).not.toHaveBeenCalled();
		expect(api.preview).not.toHaveBeenCalled();
		expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
	});

	it("does not open a row when Enter has no keyboard anchor", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();

		await user.keyboard("{Enter}");
		await nextTick();

		expect(api.updateTab).not.toHaveBeenCalled();
		expect(api.headObject).not.toHaveBeenCalled();
		const configsRow = objectListRow(objectList, "configs");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id);
		expect(screen.getByText("No selection")).toBeInTheDocument();
	});
});

describe("object list keyboard preview", () => {
	it("supports legacy Spacebar key values for object previews", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await selectManifest(user);
		vi.mocked(api.updateTab).mockClear();
		vi.mocked(api.headObject).mockClear();
		vi.mocked(api.preview).mockClear();

		const objectList = screen.getByLabelText("Object list");
		objectList.focus();
		fireEvent.keyDown(objectList, { key: "Spacebar" });

		await waitFor(() =>
			expect(api.preview).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionId,
					bucket: "example-backups",
					key: "manifest.json",
					requestId: expect.stringMatching(/^preview-/u),
				}),
			),
		);
		expect(api.updateTab).not.toHaveBeenCalled();
		expectPreviewOverlay();
	});

	it("starts a new keyboard range when filtering hides the anchor", async () => {
		const { api, objectList, user } = await renderFocusedObjectList();

		await user.keyboard("{Home}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["configs/"],
					selectedRowIds: ["prefix:configs/"],
				}),
			),
		);

		await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "manifest");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ filterText: "manifest" })),
		);
		vi.mocked(api.updateTab).mockClear();
		objectList.focus();
		await user.keyboard("{Shift>}{ArrowDown}{/Shift}");

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					selectedKeys: ["manifest.json"],
					selectedRowIds: ["object:manifest.json"],
				}),
			),
		);
		const manifestRow = objectListRow(objectList, "manifest.json");
		expect(manifestRow).toHaveAttribute("aria-selected", "true");
		expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(manifestRow).id);
	});
});
