/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  chooseExactDownloadFile,
  expectManifestFileDownloadStarted,
  openManifestDownloadDialog,
  submitDownload,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request exact-file submit flow", () => {
  installAppTestHooks();

  it("starts single-object downloads to an exact file path", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await chooseExactDownloadFile(user);

    expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json");
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/bucky-downloads/custom-manifest.json",
    );
    expect(screen.getByText("Exact file path selected.")).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Remember as default download directory" }),
    ).not.toBeInTheDocument();

    await submitDownload(user);

    await expectManifestFileDownloadStarted(api, "/tmp/bucky-downloads/custom-manifest.json");
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
  });

  it("re-prompts for an exact file path when starting with a blank file destination", async () => {
    const chooseSavePath = vi
      .fn()
      .mockResolvedValueOnce("/tmp/downloads/manifest.json")
      .mockResolvedValueOnce("/tmp/downloads/final-manifest.json");
    const { api } = await renderWithMockApi({ api: { chooseSavePath } });
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await chooseExactDownloadFile(user);
    await user.clear(screen.getByLabelText("Download destination"));
    await submitDownload(user);

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledTimes(2));
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "manifest.json");
    await expectManifestFileDownloadStarted(api, "/tmp/downloads/final-manifest.json");
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
  });
});
