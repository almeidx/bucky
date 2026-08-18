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

describe("upload optimistic queued-only flow", () => {
  installAppTestHooks();

  it("queues uploads without adding rows when no local basename is available", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [{ path: "/", kind: "directory" as const }]);
    const { user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });
    const objectList = screen.getByRole("grid", { name: "Object list" });

    await queueUploadFromToolbar(user);

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(chooseUploadPaths).toHaveBeenCalledOnce();
    expect(within(objectList).queryByRole("rowheader", { name: "/" })).toBeNull();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
  });
});
