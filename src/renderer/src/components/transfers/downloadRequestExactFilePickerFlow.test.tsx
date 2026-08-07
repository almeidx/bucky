/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  chooseExactDownloadFile,
  openManifestDownloadDialog,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request exact-file picker flow", () => {
  installAppTestHooks();

  it("suggests exact-file downloads under the configured default directory", async () => {
    const { api } = await renderWithMockApi({
      config: {
        defaultDownloadDirectory: "/tmp/default-downloads/",
        alwaysAskDownloadDirectory: true,
      },
    });
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await chooseExactDownloadFile(user);

    expect(api.chooseSavePath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/bucky-downloads/custom-manifest.json",
    );
  });

  it("reopens exact-file download picking from the selected file path", async () => {
    const chooseSavePath = vi
      .fn()
      .mockResolvedValueOnce("/tmp/downloads/manifest.json")
      .mockResolvedValueOnce("/tmp/downloads/manifest-copy.json");
    const { api } = await renderWithMockApi({ api: { chooseSavePath } });
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await chooseExactDownloadFile(user);
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/downloads/manifest.json",
    );

    await chooseExactDownloadFile(user);

    expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
    expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "/tmp/downloads/manifest.json");
    expect(screen.getByLabelText("Download destination")).toHaveValue(
      "/tmp/downloads/manifest-copy.json",
    );
  });
});
