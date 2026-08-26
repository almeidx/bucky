/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
} from "../../../../test/appTestHarness.js";
import { renderSelectedManifest } from "./objectOperationDialogFlowTestHelpers.js";

describe("object operation dialog rename flow", () => {
  installAppTestHooks();

  it("starts same-bucket rename plans from the inspector", async () => {
    const { api, user } = await renderSelectedManifest();

    await chooseInspectorAction(user, "Move selection");
    await waitFor(() => expect(screen.getByLabelText("Destination prefix")).toHaveFocus());
    expect(screen.queryByLabelText("Confirmation")).not.toBeInTheDocument();
    expect(screen.getByText(/not atomic/u)).toBeInTheDocument();
    expect(
      screen.getByText(/partial failure can leave objects in both locations/u),
    ).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive");
    expect(screen.getByText("s3://example-backups/archivemanifest.json")).toBeInTheDocument();
    expect(screen.getByText("manifest.json → archivemanifest.json")).toBeInTheDocument();
    expect(screen.getByLabelText("Destination prefix")).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByLabelText("Move")).toBeEnabled();
    await user.type(screen.getByLabelText("Destination prefix"), "/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(
      screen.getByText(/Overwrite policy may replace existing destination objects/u),
    ).toBeInTheDocument();
    expect(screen.getByText("manifest.json → archive/manifest.json")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    expect(
      screen.queryByText(/Overwrite policy may replace existing destination objects/u),
    ).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "skip",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "More object actions" })).toHaveFocus(),
    );
  });

  it("starts cross-bucket rename plans from the inspector", async () => {
    const { api, user } = await renderSelectedManifest();

    await chooseInspectorAction(user, "Move selection");
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.type(screen.getByLabelText("Destination bucket"), "archive-bucket");
    expect(screen.getByLabelText("Destination prefix")).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByLabelText("Move")).toBeEnabled();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    expect(screen.getByText("s3://archive-bucket/archive/manifest.json")).toBeInTheDocument();
    expect(screen.getByText("manifest.json → archive/manifest.json")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "archive-bucket",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
  });

  it("treats a blank rename destination bucket as the current bucket", async () => {
    const { api, user } = await renderSelectedManifest();

    await chooseInspectorAction(user, "Move selection");
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.type(screen.getByLabelText("Destination bucket"), "   ");
    expect(
      screen.getByText(/Enter a bucket name or leave the field empty to use example-backups/u),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Destination bucket")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Move")).toBeDisabled();
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    expect(
      screen.getByText(
        /Overwrite policy may replace existing destination objects in example-backups/u,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Move"));

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "archive/",
          remoteConflictPolicy: "overwrite",
          items: [
            expect.objectContaining({
              sourceKey: "manifest.json",
              destinationKey: "archive/manifest.json",
            }),
          ],
        }),
      ),
    );
  });
});
