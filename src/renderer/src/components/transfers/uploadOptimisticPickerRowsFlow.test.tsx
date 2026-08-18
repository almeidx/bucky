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
import { renderUploadReady } from "./uploadFlowTestHelpers.js";
import { queueUploadFromToolbar } from "./uploadOptimisticFlowTestHelpers.js";

describe("upload optimistic picker rows flow", () => {
  installAppTestHooks();

  it("adds picker uploads to loaded rows optimistically after queueing", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/uploads/new-upload.json", kind: "file" as const },
      { path: "/tmp/uploads/second-upload.json", kind: "file" as const },
      { path: "/tmp/README.md", kind: "file" as const },
      { path: "/tmp/uploads/new-upload.json", kind: "file" as const },
    ]);
    const { user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "new-upload.json" })).toBeNull();
    expect(within(objectList).queryByRole("rowheader", { name: "second-upload.json" })).toBeNull();

    await queueUploadFromToolbar(user);

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: [
          "/tmp/uploads/new-upload.json",
          "/tmp/uploads/second-upload.json",
          "/tmp/README.md",
          "/tmp/uploads/new-upload.json",
        ],
        conflictPolicy: "overwrite",
      }),
    );
    expect(chooseUploadPaths).toHaveBeenCalledOnce();
    expect(within(objectList).getByRole("rowheader", { name: "new-upload.json" })).toBeVisible();
    expect(within(objectList).getByRole("rowheader", { name: "second-upload.json" })).toBeVisible();
    expect(screen.getByText("Upload queued; added 2 loaded rows.")).toBeInTheDocument();
  });
});
