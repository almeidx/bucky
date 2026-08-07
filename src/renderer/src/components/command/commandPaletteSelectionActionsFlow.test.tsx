/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  openCommandPalette,
  openCommandPaletteForSelectedManifest,
} from "./commandPaletteObjectActionsFlowTestHelpers.js";

describe("command palette selection actions flow", () => {
  installAppTestHooks();

  it("invokes selection actions from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await openCommandPaletteForSelectedManifest(user);

    expect(await screen.findByText("Selection")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Download Selection" })).toHaveAccessibleDescription(
      "Download the selected items with saved preferences.",
    );
    expect(screen.getByText("Download Options")).toBeInTheDocument();
    expect(screen.getByText("Copy Keys")).toBeInTheDocument();
    expect(screen.getByText("Copy S3 URIs")).toBeInTheDocument();
    expect(screen.getByText("Copy Selection to Prefix")).toBeInTheDocument();
    expect(await screen.findByText("Delete Selection")).toBeInTheDocument();
    expect(screen.getByText("Rename or Move Selection")).toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "Copy Keys" }));
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Copy S3 URIs" }));
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Download Options" }));

    expect(await screen.findByRole("heading", { name: "Download" })).toBeInTheDocument();
  });

  it("starts selected downloads from the command palette", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();

    await openCommandPaletteForSelectedManifest(user);
    await user.click(screen.getByRole("option", { name: "Download Selection" }));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
    expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument();
  });

  it("selects all loaded rows from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await openCommandPalette(user);
    await user.click(screen.getByRole("option", { name: "Select All Loaded" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );
    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
  });
});
