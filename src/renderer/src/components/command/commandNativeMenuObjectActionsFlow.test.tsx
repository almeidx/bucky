/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  emitNativeMenuCommand,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("command native menu object action flow", () => {
  installAppTestHooks();

  it("runs selection actions from the native menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await emitNativeMenuCommand(api, "copy-key");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await emitNativeMenuCommand(api, "copy-uri");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await emitNativeMenuCommand(api, "select-all");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );

    await emitNativeMenuCommand(api, "download");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Download destination")).not.toBeInTheDocument(),
    );

    vi.mocked(api.listPrefix).mockClear();
    await emitNativeMenuCommand(api, "refresh");
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );

    await emitNativeMenuCommand(api, "edit-connection");
    const dialog = await screen.findByRole("dialog", { name: "Edit Connection" });
    expect(within(dialog).getByLabelText("Display name")).toHaveValue("AWS");
  });

  it("keeps native object accelerators scoped to the focused object workspace", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await selectManifest(user);
    await waitFor(() =>
      expect(api.setNativeMenuState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectContextFocused: true,
          selectedRowCount: 1,
        }),
      ),
    );

    await user.click(screen.getByRole("textbox", { name: "Path or S3 URI" }));
    await waitFor(() =>
      expect(api.setNativeMenuState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectContextFocused: false,
          selectedRowCount: 1,
        }),
      ),
    );
  });

  it("exposes the existing rename and delete flows through the native Edit menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await emitNativeMenuCommand(api, "rename-selection");
    const renameDialog = await screen.findByRole("dialog", { name: "Rename File" });
    await user.click(within(renameDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename File" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "delete-selection");
    const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(deleteDialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(api.startDelete).not.toHaveBeenCalled();
  });
});
