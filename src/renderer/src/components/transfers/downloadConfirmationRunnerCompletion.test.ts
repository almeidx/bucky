import { describe, expect, it, vi } from "vitest";
import {
  createHarness,
  downloadDialog,
  objectPage,
  snapshotWithConfig,
  type SetDownloadPreferences,
  type StartDownload,
} from "./downloadConfirmationRunnerTestHelpers.js";

describe("downloadConfirmationRunner completion", () => {
  it("persists changed download preferences before starting downloads", async () => {
    const nextSnapshot = snapshotWithConfig({
      defaultDownloadDirectory: "/tmp/picked-directory",
      alwaysAskDownloadDirectory: true,
    });
    const harness = createHarness({
      api: {
        setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () => nextSnapshot),
      },
      dialog: downloadDialog({ alwaysAsk: true, rememberDefault: true }),
      snapshot: snapshotWithConfig({
        defaultDownloadDirectory: "/tmp/old-default",
        alwaysAskDownloadDirectory: false,
      }),
    });

    await harness.actions.confirmDownload();

    expect(harness.api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/picked-directory", true);
    expect(harness.applyDownloadPreferencesSnapshot).toHaveBeenCalledWith(nextSnapshot);
    expect(harness.staleGuards.closeStaleDownloadDialogAfterSnapshot).toHaveBeenCalledWith(
      downloadDialog({ alwaysAsk: true, rememberDefault: true }),
      nextSnapshot,
    );
    expect(harness.api.startDownload).toHaveBeenCalledWith({
      connectionId: "connection-1",
      bucket: "example-backups",
      keys: ["manifest.json"],
      prefixes: [],
      destination: "/tmp/picked-directory",
      destinationKind: "directory",
      conflictPolicy: "rename",
    });
    expect(vi.mocked(harness.api.setDownloadPreferences).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(harness.api.startDownload).mock.invocationCallOrder[0]!,
    );
  });

  it("suppresses start after preference persistence makes the dialog stale", async () => {
    const dialog = downloadDialog({ rememberDefault: true });
    const nextSnapshot = snapshotWithConfig({
      defaultDownloadDirectory: "/tmp/picked-directory",
    });
    const closeStaleDownloadDialogAfterSnapshot = vi.fn<() => boolean>(() => true);
    const harness = createHarness({
      api: {
        setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () => nextSnapshot),
      },
      dialog,
      staleGuards: {
        closeStaleDownloadDialogAfterSnapshot,
      },
    });

    await harness.actions.confirmDownload();

    expect(harness.api.setDownloadPreferences).toHaveBeenCalledOnce();
    expect(harness.applyDownloadPreferencesSnapshot).toHaveBeenCalledWith(nextSnapshot);
    expect(closeStaleDownloadDialogAfterSnapshot).toHaveBeenCalledWith(dialog, nextSnapshot);
    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
  });

  it("records start failures unless the download dialog is stale", async () => {
    const previousPage = {
      ...objectPage(),
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading downloads.",
      fullyLoaded: false,
    };
    const activeFailure = createHarness({
      dialog: downloadDialog({ destination: "/tmp/downloads" }),
      api: {
        startDownload: vi.fn<StartDownload>(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
      page: previousPage,
    });
    const staleFailure = createHarness({
      dialog: downloadDialog({ destination: "/tmp/downloads" }),
      api: {
        startDownload: vi.fn<StartDownload>(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
      staleGuards: {
        closeStaleDownloadDialogFor: () => true,
      },
    });

    await activeFailure.actions.confirmDownload();
    await staleFailure.actions.confirmDownload();

    expect(activeFailure.page).toEqual({
      ...previousPage,
      status: "Download start failed: Download queue unavailable.",
    });
    expect(staleFailure.page).toEqual(objectPage());
  });
});
