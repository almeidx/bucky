/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  makeOperationReport,
} from "../../test/appTestHarness.js";
import { renderUploadReady, uploadDialogName } from "./uploadFlowTestHelpers.js";

describe("upload dialog submit flow", () => {
  installAppTestHooks();

  it("opens an upload dialog from the toolbar and starts an upload", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/README.md", kind: "file" as const },
    ]);
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });
    expect(within(dialog).getByText(/1 local item/u)).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/README.md")).toBeInTheDocument();
    const conflictPolicy = within(dialog).getByLabelText("Remote conflict policy");

    expect(
      within(dialog).getByText("Remote conflict policy", { selector: "label" }),
    ).toHaveAttribute("for", "upload-remote-conflict-policy");
    expect(conflictPolicy).toBeInstanceOf(HTMLSelectElement);

    await user.selectOptions(conflictPolicy, "skip");
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/README.md"],
        conflictPolicy: "skip",
      }),
    );
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
  });
});
