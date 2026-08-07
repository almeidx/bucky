/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  downloadDialogName,
  expectManifestDownloadStarted,
  openManifestDownloadDialog,
  submitDownload,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request start-time destination flow", () => {
  installAppTestHooks();

  it("keeps the download dialog open when the start-time directory picker is canceled", async () => {
    const { api } = await renderWithMockApi({
      api: {
        chooseDirectory: vi.fn(async () => undefined),
      },
    });
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await submitDownload(user);

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
    expect(screen.getByLabelText("Download destination")).toHaveValue("");
    expect(screen.queryByText(/Download destination selection failed/u)).not.toBeInTheDocument();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("establishes the first default download directory from the start-time picker", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await submitDownload(user);

    await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
    );
    await expectManifestDownloadStarted(api, {
      destination: "/tmp/bucky-downloads",
      conflictPolicy: "rename",
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: downloadDialogName })).not.toBeInTheDocument(),
    );
  });
});
