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

const duplicateReactKeyWarning = "Encountered two children with the same key";

describe("upload optimistic dedupe flow", () => {
  installAppTestHooks();

  it("deduplicates optimistic upload rows with the same remote key", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/uploads/site-a/report.json", kind: "file" as const },
      { path: "/tmp/uploads/site-b/report.json", kind: "file" as const },
    ]);

    try {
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
          paths: ["/tmp/uploads/site-a/report.json", "/tmp/uploads/site-b/report.json"],
          conflictPolicy: "overwrite",
        }),
      );
      expect(chooseUploadPaths).toHaveBeenCalledOnce();
      expect(within(objectList).getAllByRole("rowheader", { name: "report.json" })).toHaveLength(1);
      expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
      expect(consoleError.mock.calls.flat().join("\n")).not.toContain(duplicateReactKeyWarning);
    } finally {
      consoleError.mockRestore();
    }
  });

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
