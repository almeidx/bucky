/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { makeWorkspaceActions } from "./workspaceFlowTestActions.js";
import { row, secondRow, tab } from "./workspaceFlowTestFixtures.js";
import { renderWorkspace } from "./workspaceFlowTestRender.js";

describe("workspace browse surface flow", () => {
  afterEach(() => {
    cleanup();
  });

  it("keeps browser, topbar, and inspector data consistent and forwards events", async () => {
    const user = userEvent.setup();
    const actions = makeWorkspaceActions();
    renderWorkspace({ actions });

    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(screen.getByText("2 items")).toBeInTheDocument();
    expect(screen.getByText("1 selected")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "app.log" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide inspector" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "Toggle Sidebar" })).toHaveAttribute(
      "data-slot",
      "sidebar-trigger",
    );
    expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveClass(
      "grid",
      "xl:grid-cols-[auto_minmax(0,1fr)_minmax(200px,320px)_auto_auto]",
    );
    expect(screen.getByRole("group", { name: "Browser navigation" })).toHaveAttribute(
      "data-slot",
      "button-group",
    );
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveAttribute(
      "data-slot",
      "input-group-control",
    );
    const filterInput = screen.getByRole("textbox", { name: "Toolbar filter loaded rows" });
    expect(filterInput).toHaveAttribute("data-slot", "input-group-control");
    expect(filterInput.closest(".bucket-filter")?.tagName).toBe("DIV");
    expect(filterInput.closest("label")).toBeNull();
    expect(
      within(screen.getByRole("grid", { name: "Object list" })).getByRole("columnheader", {
        name: "Name",
      }),
    ).toHaveAttribute("aria-sort", "ascending");

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await user.click(screen.getByRole("button", { name: "Upload files or folders" }));
    await user.click(screen.getByRole("button", { name: "Sort by name" }));
    await user.click(screen.getByRole("button", { name: "Cancel load all rows" }));
    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await user.dblClick(
      within(screen.getByRole("grid", { name: "Object list" })).getByText("app.log"),
    );

    expect(actions.topBar.onRefresh).toHaveBeenCalledOnce();
    expect(actions.topBar.onUpload).toHaveBeenCalledOnce();
    expect(actions.browser.onSort).toHaveBeenCalledWith("name");
    expect(actions.browser.onCancelLoadAll).toHaveBeenCalledOnce();
    expect(actions.inspector.onPreview).toHaveBeenCalledOnce();
    expect(actions.browser.onOpenRow).toHaveBeenCalledWith(row);
  });

  it("renders the object grid from visible rows instead of all loaded page rows", () => {
    renderWorkspace({
      browser: {
        selectedRowIdSet: new Set([secondRow.id]),
        selectedRows: [secondRow],
        visibleRows: [secondRow],
      },
      tab: {
        ...tab,
        filterText: "audit",
        selectedKeys: [secondRow.key],
        selectedRowIds: [secondRow.id],
      },
    });

    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByText("2 items")).toBeInTheDocument();
    expect(screen.getByRole("grid", { name: "Object list" })).toHaveAttribute("aria-rowcount", "2");
    expect(screen.getByText("audit.json")).toBeInTheDocument();
    expect(screen.queryByText("app.log")).not.toBeInTheDocument();
  });
});
