import { describe, expect, it, vi } from "vitest";
import { createHarness } from "./downloadConfirmationRunnerHarness.js";
import {
  connectionId,
  downloadDialog,
  objectPage,
  snapshotWithConfig,
} from "./downloadConfirmationRunnerTestFixtures.js";
import type {
  ChooseDirectory,
  SetDownloadPreferences,
  StartDownload,
} from "./downloadConfirmationRunnerTestTypes.js";

describe("downloadConfirmationRunner", () => {
  it("does not confirm when the active dialog is not a download", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmDownload();

    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.api.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.applyDownloadPreferencesSnapshot).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeStaleDownloadDialog).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeStaleDownloadDialogAfterSnapshot).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeStaleDownloadDialogFor).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  it("starts downloads with a trimmed selected destination and closes the dialog", async () => {
    const dialog = downloadDialog({ destination: " /tmp/downloads " });
    const harness = createHarness({ dialog });

    await harness.actions.confirmDownload();

    expect(harness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.api.startDownload).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      keys: ["manifest.json"],
      prefixes: [],
      destination: "/tmp/downloads",
      destinationKind: "directory",
      pathLayout: "selection",
      conflictPolicy: "rename",
    });
    expect(harness.staleGuards.closeStaleDownloadDialog).toHaveBeenCalledWith(dialog.source);
    expect(
      vi.mocked(harness.staleGuards.closeStaleDownloadDialog).mock.invocationCallOrder[0]!,
    ).toBeLessThan(vi.mocked(harness.api.startDownload).mock.invocationCallOrder[0]!);
    expect(harness.staleGuards.closeDownloadDialog).toHaveBeenCalledWith(dialog);
  });

  it("suppresses selected-destination downloads when the dialog source is stale", async () => {
    const dialog = downloadDialog({ destination: "/tmp/downloads" });
    const closeStaleDownloadDialog = vi.fn<() => boolean>(() => true);
    const harness = createHarness({
      dialog,
      staleGuards: { closeStaleDownloadDialog },
    });

    await harness.actions.confirmDownload();

    expect(closeStaleDownloadDialog).toHaveBeenCalledWith(dialog.source);
    expect(harness.api.chooseDirectory).not.toHaveBeenCalled();
    expect(harness.api.chooseSavePath).not.toHaveBeenCalled();
    expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(harness.applyDownloadPreferencesSnapshot).not.toHaveBeenCalled();
    expect(harness.api.startDownload).not.toHaveBeenCalled();
    expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
    expect(harness.page).toEqual(objectPage());
  });

  describe("destination selection", () => {
    it.each([
      {
        destinationKind: "directory",
        dialogOverrides: {},
        defaultDownloadDirectory: "/tmp/default-downloads",
        pickerArgument: "/tmp/default-downloads",
        started: { destination: "/tmp/picked-directory" },
      },
      {
        destinationKind: "file",
        dialogOverrides: { destinationKind: "file" as const },
        defaultDownloadDirectory: "/tmp/default-downloads/",
        pickerArgument: "/tmp/default-downloads/manifest.json",
        started: { destination: "/tmp/manifest-copy.json", destinationKind: "file" },
      },
    ])(
      "chooses a $destinationKind destination when none is selected",
      async ({
        destinationKind,
        dialogOverrides,
        defaultDownloadDirectory,
        pickerArgument,
        started,
      }) => {
        const dialog = downloadDialog(dialogOverrides);
        const harness = createHarness({
          dialog,
          snapshot: snapshotWithConfig({ defaultDownloadDirectory }),
        });

        await harness.actions.confirmDownload();

        const picker =
          destinationKind === "file" ? harness.api.chooseSavePath : harness.api.chooseDirectory;
        expect(picker).toHaveBeenCalledWith(pickerArgument);
        expect(harness.api.startDownload).toHaveBeenCalledWith(expect.objectContaining(started));
        expect(harness.staleGuards.closeDownloadDialog).toHaveBeenCalledWith(dialog);
      },
    );

    it("does not start downloads when the destination picker is canceled", async () => {
      const harness = createHarness({
        api: {
          chooseDirectory: vi.fn<ChooseDirectory>(async () => undefined),
        },
      });

      await harness.actions.confirmDownload();

      expect(harness.api.startDownload).not.toHaveBeenCalled();
      expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
      expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
      expect(harness.page).toEqual(objectPage());
    });

    it.each([
      {
        outcome: "resolves",
        makeChooseDirectory: () => vi.fn<ChooseDirectory>(async () => "/tmp/picked-directory"),
      },
      {
        outcome: "fails",
        makeChooseDirectory: () =>
          vi.fn<ChooseDirectory>(async () => {
            throw new Error("Portal picker unavailable.");
          }),
      },
    ])(
      "suppresses start after destination selection $outcome and makes the dialog stale",
      async ({ makeChooseDirectory }) => {
        const closeStaleDownloadDialog = vi
          .fn<() => boolean>()
          .mockReturnValueOnce(false)
          .mockReturnValueOnce(true);
        const harness = createHarness({
          api: { chooseDirectory: makeChooseDirectory() },
          dialog: downloadDialog(),
          staleGuards: { closeStaleDownloadDialog },
        });

        await harness.actions.confirmDownload();

        expect(harness.api.chooseDirectory).toHaveBeenCalledOnce();
        expect(harness.api.setDownloadPreferences).not.toHaveBeenCalled();
        expect(harness.api.startDownload).not.toHaveBeenCalled();
        expect(harness.staleGuards.closeDownloadDialog).not.toHaveBeenCalled();
        expect(harness.page).toEqual(objectPage());
      },
    );

    it("keeps destination picker failures in the configured dialog", async () => {
      const previousPage = {
        ...objectPage(),
        continuationToken: "next",
        isTruncated: true,
        loading: true,
        status: "Loading downloads.",
        fullyLoaded: false,
      };
      const harness = createHarness({
        api: {
          chooseDirectory: vi.fn<ChooseDirectory>(async () => {
            throw new Error("Portal picker unavailable.");
          }),
        },
        page: previousPage,
      });

      await harness.actions.confirmDownload();

      expect(harness.page).toEqual(previousPage);
      expect(harness.api.startDownload).not.toHaveBeenCalled();
    });
  });

  describe("completion", () => {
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

      expect(harness.api.setDownloadPreferences).toHaveBeenCalledWith(
        "/tmp/picked-directory",
        true,
      );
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
        pathLayout: "selection",
        conflictPolicy: "rename",
      });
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

    it("keeps preference persistence failures in the captured configured dialog", async () => {
      const dialog = downloadDialog({ rememberDefault: true });
      const harness = createHarness({
        api: {
          setDownloadPreferences: vi.fn<SetDownloadPreferences>(async () => {
            throw new Error("Settings are read-only.");
          }),
        },
        dialog,
      });

      await harness.actions.confirmDownload();

      expect(harness.dialog).toEqual({
        ...dialog,
        error: "Download preference save failed: Settings are read-only.",
      });
      expect(harness.applyDownloadPreferencesSnapshot).not.toHaveBeenCalled();
      expect(harness.api.startDownload).not.toHaveBeenCalled();
    });

    it("keeps start failures in the active configured dialog", async () => {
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

      expect(activeFailure.page).toEqual(previousPage);
      expect(staleFailure.page).toEqual(objectPage());
    });
  });
});
