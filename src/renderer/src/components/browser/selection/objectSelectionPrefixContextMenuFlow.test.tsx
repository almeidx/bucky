/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object selection prefix context-menu flow", () => {
  installAppTestHooks();

  it("opens a row context menu and copies the selected prefix S3 URI", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    expect(within(menu).queryByRole("menuitem", { name: "Create Presigned URL" })).toBeNull();

    await user.click(within(menu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/configs/");
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
  });

  it("uses the positioned menu primitive for zero-coordinate events", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 0, clientY: 0 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    expect(menu).not.toHaveAttribute("style");
    expect(document.querySelector(".context-menu-positioner")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
  });
});
