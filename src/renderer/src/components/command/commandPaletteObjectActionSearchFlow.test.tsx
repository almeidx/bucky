/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  expectPreviewOverlay,
  installAppTestHooks,
  renderWithMockApi,
  runPaletteCommand,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("command palette object action search flow", () => {
  installAppTestHooks();

  it("runs selected object utility actions from filtered command palette results", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await runPaletteCommand(user, "Copy Keys", "copy keys");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await runPaletteCommand(user, "Copy S3 URIs", "copy s3");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    vi.mocked(api.preview).mockClear();
    await runPaletteCommand(user, "Preview Object", "preview");
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          key: "manifest.json",
        }),
      ),
    );
    expectPreviewOverlay();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Create Presigned URL", "presigned");
    expect(await screen.findByRole("dialog", { name: "Presigned GET" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Presigned GET" })).not.toBeInTheDocument(),
    );
  });

  it("opens selected object mutation dialogs from filtered command palette results", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await runPaletteCommand(user, "Edit Metadata", "metadata");
    expect(await screen.findByRole("dialog", { name: "Metadata Rewrite" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Metadata Rewrite" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Rename or Move Selection", "rename");
    expect(await screen.findByRole("dialog", { name: "Rename / Move" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename / Move" })).not.toBeInTheDocument(),
    );

    await selectManifest(user);
    await runPaletteCommand(user, "Download Options", "download options");
    expect(await screen.findByRole("dialog", { name: "Download" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument(),
    );

    await selectManifest(user);
    await runPaletteCommand(user, "Delete Selection", "delete selection");
    expect(await screen.findByRole("alertdialog", { name: "Delete" })).toBeInTheDocument();
    await user.click(screen.getByLabelText("Cancel delete"));
  });
});
