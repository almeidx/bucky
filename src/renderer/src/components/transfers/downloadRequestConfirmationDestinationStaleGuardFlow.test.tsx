/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { deferred, installAppTestHooks, selectManifest } from "../../test/appTestHarness.js";
import {
  expectDownloadDialogClosedWithStaleStatus,
  renderDownloadConfirmationStaleHarness,
} from "./downloadRequestConfirmationStaleGuardFlowTestHelpers.js";

describe("download request confirmation destination stale guard flow", () => {
  installAppTestHooks();

  it("does not start downloads when the start-time picker resolves after active tab changes", async () => {
    const directoryPick = deferred<string | undefined>();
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
    await act(async () => {
      directoryPick.resolve("/tmp/stale-downloads");
      await directoryPick.promise;
    });

    await expectDownloadDialogClosedWithStaleStatus();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not surface start-time picker failures after active tab changes", async () => {
    const directoryPick = deferred<string | undefined>();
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
    await act(async () => {
      directoryPick.reject(new Error("Portal picker unavailable."));
      await directoryPick.promise.catch(() => undefined);
    });

    await expectDownloadDialogClosedWithStaleStatus();
    expect(
      screen.queryByText("Download destination selection failed: Portal picker unavailable."),
    ).toBeNull();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("does not surface blank exact-file picker failures after active tab changes", async () => {
    const filePick = deferred<string | undefined>();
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
    await act(async () => {
      filePick.reject(new Error("Save picker unavailable."));
      await filePick.promise.catch(() => undefined);
    });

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
