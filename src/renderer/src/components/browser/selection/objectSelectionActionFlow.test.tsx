/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";

describe("object selection action flow", () => {
  installAppTestHooks();

  it("confirms object deletes from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");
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

  it("opens the delete confirmation from the Delete key", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.startDelete).mockClear();

    await user.keyboard("{Delete}");

    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(api.startDelete).not.toHaveBeenCalled();

    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
  });

  it("ignores Delete, F2, and Ctrl-D when no object rows are selected", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.bucketVersioning).mockClear();
    vi.mocked(api.chooseDirectory).mockClear();
    vi.mocked(api.localPathExists).mockClear();
    vi.mocked(api.startDelete).mockClear();
    vi.mocked(api.startDownload).mockClear();
    vi.mocked(api.startRename).mockClear();

    await user.keyboard("{Delete}");
    await user.keyboard("{F2}");
    await user.keyboard("{Control>}d{/Control}");
    await nextTick();

    expect(api.bucketVersioning).not.toHaveBeenCalled();
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDelete).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(api.startRename).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename File" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
  });
});
