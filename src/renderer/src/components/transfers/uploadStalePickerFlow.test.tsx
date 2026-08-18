/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { deferred, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  expectStaleUploadStatus,
  expectUploadDialogClosed,
  renderUploadSwitchHarness,
  type ChooseUploadPathsResult,
} from "./uploadStaleGuardFlowTestHelpers.js";

describe("upload stale picker flow", () => {
  installAppTestHooks();

  it("closes stale upload picker results after the active tab changes", async () => {
    const picker = deferred<ChooseUploadPathsResult>();
    const { api, switchActiveTab, user } = await renderUploadSwitchHarness({
      api: {
        chooseUploadPaths: vi.fn(() => picker.promise),
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    await switchActiveTab();
    await act(async () => {
      picker.resolve([{ path: "/tmp/site", kind: "directory" }]);
      await picker.promise;
    });

    expect(api.startUpload).not.toHaveBeenCalled();
    await expectStaleUploadStatus();
    expectUploadDialogClosed();
  });

  it("suppresses stale upload picker failures after the active tab changes", async () => {
    const picker = deferred<ChooseUploadPathsResult>();
    const { api, switchActiveTab, user } = await renderUploadSwitchHarness({
      api: {
        chooseUploadPaths: vi.fn(() => picker.promise),
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    await switchActiveTab();
    await act(async () => {
      picker.reject(new Error("Portal picker closed unexpectedly."));
      await picker.promise.catch(() => undefined);
    });

    expect(api.startUpload).not.toHaveBeenCalled();
    await expectStaleUploadStatus();
    expect(screen.queryByText(/Upload file selection failed/u)).not.toBeInTheDocument();
    expectUploadDialogClosed();
  });
});
