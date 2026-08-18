/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks } from "../../test/appTestHarness.js";
import { renderUploadReady, uploadDialogName } from "./uploadFlowTestHelpers.js";

describe("upload failure flow", () => {
  installAppTestHooks();

  it("surfaces upload picker failures without opening a dialog", async () => {
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));

    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    expect(
      await screen.findByText("Upload file selection failed: Portal picker unavailable."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).toBeNull();
  });

  it("surfaces upload start failures without closing the dialog", async () => {
    const startUpload = vi.fn(async () => {
      throw new Error("Upload queue unavailable.");
    });
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths: vi.fn(async () => [{ path: "/tmp/site", kind: "directory" as const }]),
        startUpload,
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/site"],
        conflictPolicy: "overwrite",
      }),
    );
    const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
    expect(alert).toHaveTextContent("Upload start failed: Upload queue unavailable.");
    expect(screen.queryByText("Upload queued.")).not.toBeInTheDocument();
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
  });
});
