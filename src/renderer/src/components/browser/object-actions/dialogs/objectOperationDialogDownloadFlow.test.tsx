/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import { renderSelectedManifest } from "./objectOperationDialogFlowTestHelpers.js";

describe("object operation dialog download flow", () => {
  installAppTestHooks();

  it("starts downloads from the inspector", async () => {
    const { api, user } = await renderSelectedManifest();

    await user.click(screen.getByLabelText("Download"));
    expect(await screen.findByRole("dialog", { name: "Download" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Download destination")).toHaveFocus());
    expect(screen.getByRole("button", { name: "Cancel" })).not.toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Browse" }));
    await user.selectOptions(screen.getByLabelText("If a file already exists"), "overwrite");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        pathLayout: "selection",
        conflictPolicy: "overwrite",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument(),
    );
  });
});
