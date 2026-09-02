/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import {
  expectDownloadDialogClosedWithStaleStatus,
  renderDownloadConfirmationStaleHarness,
} from "./downloadRequestConfirmationStaleGuardFlowTestHelpers.js";

type Deferred<T> = PromiseWithResolvers<T>;

async function settleResolved<T>(target: Deferred<T>, value: T): Promise<void> {
  await act(async () => {
    target.resolve(value);
    await target.promise;
  });
}

async function settleRejected<T>(target: Deferred<T>, message: string): Promise<void> {
  await act(async () => {
    target.reject(new Error(message));
    await target.promise.catch(() => undefined);
  });
}

describe("download request stale guard flow", () => {
  installAppTestHooks();

  describe("stored-default target checks", () => {
    it.each([
      {
        settlement: "the target is missing",
        settle: async (target: Deferred<boolean>) => settleResolved(target, false),
      },
      {
        settlement: "the target check fails",
        settle: async (target: Deferred<boolean>) =>
          settleRejected(target, "Path probe unavailable."),
      },
      {
        settlement: "the target already exists",
        settle: async (target: Deferred<boolean>) => settleResolved(target, true),
      },
    ])(
      "does not act on stored-default downloads when the active tab changes before $settlement",
      async ({ settle }) => {
        const targetExists = Promise.withResolvers<boolean>();
        const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
          config: { defaultDownloadDirectory: "/tmp/default-downloads" },
          api: {
            localPathExists: vi.fn(() => targetExists.promise),
          },
        });
        await selectManifest(user);

        await user.click(screen.getByLabelText("Download"));
        await waitFor(() =>
          expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
        );
        await switchActiveTab();
        await settle(targetExists);

        await expectDownloadDialogClosedWithStaleStatus();
        expect(screen.queryByText(/Download target check failed/u)).toBeNull();
        expect(api.startDownload).not.toHaveBeenCalled();
      },
    );
  });

  describe("destination pickers", () => {
    it("does not apply directory picker results after active tab changes", async () => {
      const directoryPick = Promise.withResolvers<string | undefined>();
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          chooseDirectory: vi.fn(() => directoryPick.promise),
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      expect(await screen.findByRole("dialog", { name: "Download" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Browse" }));

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      await switchActiveTab();
      await settleResolved(directoryPick, "/tmp/stale-downloads");

      await expectDownloadDialogClosedWithStaleStatus();
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("does not surface directory picker failures after active tab changes", async () => {
      const directoryPick = Promise.withResolvers<string | undefined>();
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          chooseDirectory: vi.fn(() => directoryPick.promise),
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      expect(await screen.findByRole("dialog", { name: "Download" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Browse" }));

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      await switchActiveTab();
      await settleRejected(directoryPick, "Portal picker unavailable.");

      await expectDownloadDialogClosedWithStaleStatus();
      expect(
        screen.queryByText("Download destination selection failed: Portal picker unavailable."),
      ).toBeNull();
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("does not apply exact-file picker results after active tab changes", async () => {
      const filePick = Promise.withResolvers<string | undefined>();
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          chooseSavePath: vi.fn(() => filePick.promise),
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByRole("button", { name: "Save as file" }));

      await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json"));
      await switchActiveTab();
      await settleResolved(filePick, "/tmp/stale-downloads/manifest.json");

      await expectDownloadDialogClosedWithStaleStatus();
      expect(api.startDownload).not.toHaveBeenCalled();
    });
  });

  describe("start-time destination pickers", () => {
    it("does not start downloads when the start-time picker resolves after active tab changes", async () => {
      const directoryPick = Promise.withResolvers<string | undefined>();
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          chooseDirectory: vi.fn(() => directoryPick.promise),
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByLabelText("Start download"));

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      await switchActiveTab();
      await settleResolved(directoryPick, "/tmp/stale-downloads");

      await expectDownloadDialogClosedWithStaleStatus();
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("does not surface start-time picker failures after active tab changes", async () => {
      const directoryPick = Promise.withResolvers<string | undefined>();
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          chooseDirectory: vi.fn(() => directoryPick.promise),
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByLabelText("Start download"));

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      await switchActiveTab();
      await settleRejected(directoryPick, "Portal picker unavailable.");

      await expectDownloadDialogClosedWithStaleStatus();
      expect(
        screen.queryByText("Download destination selection failed: Portal picker unavailable."),
      ).toBeNull();
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("does not surface blank exact-file picker failures after active tab changes", async () => {
      const filePick = Promise.withResolvers<string | undefined>();
      const chooseSavePath = vi
        .fn()
        .mockResolvedValueOnce("/tmp/downloads/manifest.json")
        .mockImplementationOnce(() => filePick.promise);
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          chooseSavePath,
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByRole("button", { name: "Save as file" }));
      await user.clear(screen.getByLabelText("Download destination"));
      await user.click(screen.getByLabelText("Start download"));

      await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledTimes(2));
      await switchActiveTab();
      await settleRejected(filePick, "Save picker unavailable.");

      expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
      expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "manifest.json");
      await expectDownloadDialogClosedWithStaleStatus();
      expect(
        screen.queryByText("Download destination selection failed: Save picker unavailable."),
      ).toBeNull();
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
      expect(api.startDownload).not.toHaveBeenCalled();
    });
  });

  describe("confirmation completion", () => {
    it("does not surface download start failures after active tab changes during dialog start", async () => {
      const downloadStart = Promise.withResolvers<Awaited<ReturnType<BuckyApi["startDownload"]>>>();
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness({
        api: {
          startDownload: vi.fn(() => downloadStart.promise),
        },
      });
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      const dialog = await screen.findByRole("dialog", { name: "Download" });
      await user.click(within(dialog).getByRole("button", { name: "Browse" }));
      await user.selectOptions(
        within(dialog).getByLabelText("If a file already exists"),
        "overwrite",
      );
      await user.click(within(dialog).getByLabelText("Start download"));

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
      await switchActiveTab();
      await settleRejected(downloadStart, "Download queue unavailable.");

      await expectDownloadDialogClosedWithStaleStatus();
      expect(screen.queryByText("Download start failed: Download queue unavailable.")).toBeNull();
    });

    it("does not start downloads when preference persistence switches active tabs", async () => {
      const initialState = makeState();
      const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
      const { api } = await renderWithMockApi({
        appState: initialState,
        api: {
          setDownloadPreferences: vi.fn(async () => switchedSnapshot),
        },
      });
      const user = userEvent.setup();
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByLabelText("Start download"));

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      await waitFor(() =>
        expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
      );
      await expectDownloadDialogClosedWithStaleStatus();
      expect(api.startDownload).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    });

    it("does not start downloads from stale dialogs after active tab changes", async () => {
      const { api, user, switchActiveTab } = await renderDownloadConfirmationStaleHarness();
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));
      await user.click(await screen.findByRole("button", { name: "Browse" }));
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");

      await switchActiveTab();
      await user.click(screen.getByLabelText("Start download"));

      await expectDownloadDialogClosedWithStaleStatus();
      expect(api.startDownload).not.toHaveBeenCalled();
    });
  });
});
