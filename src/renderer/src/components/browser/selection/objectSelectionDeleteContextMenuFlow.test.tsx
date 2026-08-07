/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object selection delete context-menu flow", () => {
  installAppTestHooks();

  it("copies keys and starts deletes from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = () => within(objectList).getByText("manifest.json");

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    let menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Keys" }));

    expect(writeText).toHaveBeenLastCalledWith("manifest.json");
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
  });
});
