/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { deferred, installAppTestHooks, makeOperationReport } from "../../test/appTestHarness.js";
import {
  expectStaleUploadStatus,
  expectUploadDialogClosed,
  renderUploadSwitchHarness,
  type StartUploadResult,
} from "./uploadStaleGuardFlowTestHelpers.js";
import { openUploadDialog, startUploadFromDialog } from "./uploadFlowTestHelpers.js";

describe("upload stale start flow", () => {
  installAppTestHooks();

  it("suppresses stale upload start failures after the active tab changes", async () => {
    const uploadStart = deferred<StartUploadResult>();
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
    const uploadStart = deferred<StartUploadResult>();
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
