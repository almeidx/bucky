import { describe, expect, it, vi } from "vitest";
import { createHarness } from "./downloadConfirmationRunnerHarness.js";
import {
  connectionId,
  downloadDialog,
  objectPage,
  operationReport,
  snapshotWithConfig,
} from "./downloadConfirmationRunnerTestFixtures.js";
import type { ChooseDirectory, StartDownload } from "./downloadConfirmationRunnerTestTypes.js";

describe("downloadConfirmationRunnerHarness", () => {
  it("keeps harness shape and default page stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "api",
      "applyDownloadPreferencesSnapshot",
      "page",
      "setObjectPage",
      "staleGuards",
    ]);
    expect(harness.page).toEqual(objectPage());
  });

  it("uses default APIs and stale guards for a directory download", async () => {
    const dialog = downloadDialog();
    const harness = createHarness({ dialog });

    await harness.actions.confirmDownload();

    expect(harness.api.chooseDirectory).toHaveBeenCalledWith(undefined);
    expect(harness.api.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.api.startDownload).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      keys: ["manifest.json"],
      prefixes: [],
      destination: "/tmp/picked-directory",
      destinationKind: "directory",
      conflictPolicy: "rename",
    });
    expect(harness.staleGuards.closeDownloadDialog).toHaveBeenCalledWith(dialog);
  });

  it("merges partial API overrides with defaults", async () => {
    const chooseDirectory = vi.fn<ChooseDirectory>(async () => "/tmp/custom-downloads");
    const directoryHarness = createHarness({ api: { chooseDirectory } });

    await directoryHarness.actions.confirmDownload();

    expect(chooseDirectory).toHaveBeenCalledOnce();
    expect(directoryHarness.api.chooseSavePath).not.toHaveBeenCalled();
    expect(directoryHarness.api.startDownload).toHaveBeenCalledWith(
      expect.objectContaining({ destination: "/tmp/custom-downloads" }),
    );

    const startDownload = vi.fn<StartDownload>(async () => operationReport());
    const selectedHarness = createHarness({
      api: { startDownload },
      dialog: downloadDialog({ destination: "/tmp/selected" }),
    });

    await selectedHarness.actions.confirmDownload();

    expect(selectedHarness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(startDownload).toHaveBeenCalledWith(
      expect.objectContaining({ destination: "/tmp/selected" }),
    );
  });

  it("exposes live page state through the getter", () => {
    const harness = createHarness();
    const nextPage = {
      ...objectPage(),
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading downloads.",
      fullyLoaded: false,
    };

    harness.setObjectPage(nextPage);

    expect(harness.page).toBe(nextPage);

    harness.setObjectPage((current) => ({ ...current, status: "Updated." }));

    expect(harness.page).toEqual({
      ...nextPage,
      status: "Updated.",
    });
  });

  it("keeps default preference snapshots wired through the fixture factory", async () => {
    const harness = createHarness({
      dialog: downloadDialog({ rememberDefault: true }),
      snapshot: snapshotWithConfig({ defaultDownloadDirectory: "/tmp/old" }),
    });

    await harness.actions.confirmDownload();

    expect(harness.api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/picked-directory", false);
    expect(harness.applyDownloadPreferencesSnapshot).toHaveBeenCalledWith(
      snapshotWithConfig({ defaultDownloadDirectory: "/tmp/picked-directory" }),
    );
  });
});
