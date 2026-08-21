/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, makeOperationReport } from "../../test/appTestHarness.js";
import { openUploadDialog, startUploadFromDialog } from "./uploadFlowTestHelpers.js";
import {
  expectStaleUploadStatus,
  expectUploadDialogClosed,
  renderUploadSwitchHarness,
  type ChooseUploadPathsResult,
  type StartUploadResult,
} from "./uploadStaleGuardFlowTestHelpers.js";

type Deferred<T> = PromiseWithResolvers<T>;

describe("upload stale guard flow", () => {
  installAppTestHooks();

  it.each([
    {
      settlement: "resolves",
      settle: async (picker: Deferred<ChooseUploadPathsResult>) => {
        await act(async () => {
          picker.resolve([{ path: "/tmp/site", kind: "directory" }]);
          await picker.promise;
        });
      },
    },
    {
      settlement: "fails",
      settle: async (picker: Deferred<ChooseUploadPathsResult>) => {
        await act(async () => {
          picker.reject(new Error("Portal picker closed unexpectedly."));
          await picker.promise.catch(() => undefined);
        });
      },
    },
  ])(
    "closes stale upload picks when the picker $settlement after the active tab changes",
    async ({ settle }) => {
      const picker = Promise.withResolvers<ChooseUploadPathsResult>();
      const { api, switchActiveTab, user } = await renderUploadSwitchHarness({
        api: {
          chooseUploadPaths: vi.fn(() => picker.promise),
        },
      });

      await user.click(screen.getByLabelText("Upload files or folders"));
      await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
      await switchActiveTab();
      await settle(picker);

      expect(api.startUpload).not.toHaveBeenCalled();
      await expectStaleUploadStatus();
      expect(screen.queryByText(/Upload file selection failed/u)).not.toBeInTheDocument();
      expectUploadDialogClosed();
    },
  );

  it("suppresses stale upload start failures after the active tab changes", async () => {
    const uploadStart = Promise.withResolvers<StartUploadResult>();
    const { api, switchActiveTab, user } = await renderUploadSwitchHarness({
      api: {
        chooseUploadPaths: vi.fn(async () => [{ path: "/tmp/site", kind: "directory" as const }]),
        startUpload: vi.fn(() => uploadStart.promise),
      },
    });

    const dialog = await openUploadDialog(user);
    await startUploadFromDialog(user, dialog);
    await waitFor(() => expect(api.startUpload).toHaveBeenCalledOnce());
    await switchActiveTab();
    await act(async () => {
      uploadStart.reject(new Error("Upload queue unavailable."));
      await uploadStart.promise.catch(() => undefined);
    });

    await expectStaleUploadStatus();
    expect(screen.queryByText(/Upload start failed/u)).not.toBeInTheDocument();
    expectUploadDialogClosed();
  });

  it("does not add optimistic rows when upload queueing finishes after the active tab changes", async () => {
    const uploadStart = Promise.withResolvers<StartUploadResult>();
    const { api, switchActiveTab, user } = await renderUploadSwitchHarness({
      api: {
        chooseUploadPaths: vi.fn(async () => [
          { path: "/tmp/stale-upload.json", kind: "file" as const },
        ]),
        startUpload: vi.fn(() => uploadStart.promise),
      },
    });
    const objectList = screen.getByRole("grid", { name: "Object list" });

    const dialog = await openUploadDialog(user);
    await startUploadFromDialog(user, dialog);
    await waitFor(() => expect(api.startUpload).toHaveBeenCalledOnce());
    await switchActiveTab();
    await act(async () => {
      uploadStart.resolve(makeOperationReport("op_upload", "upload"));
      await uploadStart.promise;
    });

    expect(within(objectList).queryByText("stale-upload.json")).not.toBeInTheDocument();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
    expectUploadDialogClosed();
  });

  it("does not start uploads from stale dialogs after active tab changes", async () => {
    const { api, switchActiveTab, user } = await renderUploadSwitchHarness({
      api: {
        chooseUploadPaths: vi.fn(async () => [{ path: "/tmp/site", kind: "directory" as const }]),
      },
    });

    const dialog = await openUploadDialog(user);
    await switchActiveTab();
    await startUploadFromDialog(user, dialog);

    expect(api.startUpload).not.toHaveBeenCalled();
    await expectStaleUploadStatus();
    expectUploadDialogClosed();
  });
});
