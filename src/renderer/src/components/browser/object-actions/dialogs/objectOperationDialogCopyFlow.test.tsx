/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import { renderSelectedManifest } from "./objectOperationDialogFlowTestHelpers.js";

describe("object operation dialog copy flow", () => {
  installAppTestHooks();

  it("starts remote copy plans without deleting originals from the command palette", async () => {
    const { api, user } = await renderSelectedManifest();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { name: "Copy selection" }));
    expect(await screen.findByRole("heading", { name: "Copy objects" })).toBeInTheDocument();
    expect(screen.queryByText(/not atomic/u)).not.toBeInTheDocument();
    expect(screen.getByText("manifest.json → manifest.json")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    await user.click(screen.getByLabelText("Copy"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          operation: "copy",
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "skip",
          prefixItems: [],
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
              deleteOriginalAfterCopy: false,
            }),
          ],
        }),
      ),
    );
  });
});
