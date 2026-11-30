/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { getDialogState } from "../../state/dialogStore.js";
import { secondRow, tab } from "./workspaceFlowTestFixtures.js";
import { renderWorkspace } from "./workspaceFlowTestRender.js";

describe("workspace browse surface flow", () => {
	afterEach(() => {
		cleanup();
	});

	it("keeps browser, topbar, and inspector data consistent and runs their actions", async () => {
		const user = userEvent.setup();
		// The file picker and the refresh stay pending so the listing under test keeps its rows.
		const api = renderWorkspace({
			api: {
				chooseUploadPaths: vi.fn<BuckyApi["chooseUploadPaths"]>(() => new Promise(() => undefined)),
				listPrefix: vi.fn<BuckyApi["listPrefix"]>(() => new Promise(() => undefined)),
			},
		});

		expect(screen.getByText("2 items")).toBeInTheDocument();
		expect(screen.getByText("1 selected")).toBeInTheDocument();
		expect(screen.getByText("Workspace · us-east-1")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "app.log" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Hide inspector" })).toHaveAttribute("aria-pressed", "true");
		expect(screen.getByRole("button", { name: "Toggle Sidebar" })).toHaveAttribute("data-slot", "sidebar-trigger");
		expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveClass(
			"grid",
			"xl:grid-cols-[auto_minmax(0,1fr)_minmax(200px,320px)_auto_auto]",
		);
		expect(screen.getByRole("group", { name: "Browser navigation" })).toHaveAttribute("data-slot", "button-group");
		expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveAttribute("data-slot", "input-group-control");
		const filterInput = screen.getByRole("textbox", { name: "Toolbar filter loaded rows" });
		expect(filterInput).toHaveAttribute("data-slot", "input-group-control");
		expect(filterInput.closest(".bucket-filter")?.tagName).toBe("DIV");
		expect(filterInput.closest("label")).toBeNull();
		expect(
			within(screen.getByRole("grid", { name: "Object list" })).getByRole("columnheader", {
				name: "Name",
			}),
		).toHaveAttribute("aria-sort", "ascending");

		await user.click(screen.getByRole("button", { name: "Sort by Name, descending" }));
		expect(getDialogState()).toMatchObject({ kind: "load-all", reason: "sort", sort: { column: "name" } });

		await user.click(screen.getByRole("button", { name: "Cancel load all rows" }));
		expect(api.cancelListPrefixRequest).toHaveBeenCalledExactlyOnceWith("load-all");

		await user.click(screen.getByRole("button", { name: "Preview object" }));
		expect(api.preview).toHaveBeenCalledOnce();

		await user.dblClick(within(screen.getByRole("grid", { name: "Object list" })).getByText("app.log"));
		expect(api.preview).toHaveBeenCalledTimes(2);

		await user.click(screen.getByRole("button", { name: "Upload files or folders" }));
		expect(api.chooseUploadPaths).toHaveBeenCalledOnce();

		await user.click(screen.getByRole("button", { name: "Refresh objects" }));
		expect(api.listPrefix).toHaveBeenCalledOnce();
	});

	it("renders the object grid from visible rows instead of all loaded page rows", () => {
		renderWorkspace({
			tab: {
				...tab,
				filterText: "audit",
				selectedKeys: [secondRow.key],
				selectedRowIds: [secondRow.id],
			},
		});

		expect(screen.getByText("2 items")).toBeInTheDocument();
		expect(screen.getByRole("grid", { name: "Object list" })).toHaveAttribute("aria-rowcount", "2");
		expect(screen.getByText("audit.json")).toBeInTheDocument();
		expect(screen.queryByText("app.log")).not.toBeInTheDocument();
	});
});
