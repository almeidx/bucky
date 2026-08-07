/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("download request stored-default flow", () => {
  installAppTestHooks();

  it("uses the stored default download directory without prompting", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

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
    expect(api.chooseDirectory).not.toHaveBeenCalled();
  });

  it("probes stored root-directory downloads without a double slash", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/" },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    await waitFor(() => expect(api.localPathExists).toHaveBeenCalledWith("/manifest.json"));
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
  });
});
