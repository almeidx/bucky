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

    await chooseInspectorAction(user, "Rename or move");
    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
    expect(screen.getByText(/This is not atomic/u)).toBeInTheDocument();
    expect(screen.getByText(/partial failure may leave data in both/u)).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");
    expect(
      screen.getByText(/Overwrite policy may replace existing destination objects/u),
    ).toBeInTheDocument();
    expect(screen.getByText("archive/manifest.json")).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "skip");
    expect(
      screen.queryByText(/Overwrite policy may replace existing destination objects/u),
    ).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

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
  });

  it("starts cross-bucket rename plans from the inspector", async () => {
    const { api, user } = await renderSelectedManifest();

    await chooseInspectorAction(user, "Rename or move");
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.type(screen.getByLabelText("Destination bucket"), "archive-bucket");
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    expect(screen.getByText(/archive-bucket/u)).toBeInTheDocument();
    expect(screen.getByText("archive/manifest.json")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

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

    await chooseInspectorAction(user, "Rename or move");
    await user.clear(screen.getByLabelText("Destination bucket"));
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    expect(
      screen.getByText(
        /Overwrite policy may replace existing destination objects in the current bucket/u,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Start rename or move"));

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
