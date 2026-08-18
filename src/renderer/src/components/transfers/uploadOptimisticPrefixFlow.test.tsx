/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { makeObjectRow } from "../../../../shared/model.js";
import {
  connectionId,
  installAppTestHooks,
  makeOperationReport,
} from "../../test/appTestHarness.js";
import { renderUploadReady } from "./uploadFlowTestHelpers.js";
import { queueUploadFromToolbar } from "./uploadOptimisticFlowTestHelpers.js";

describe("upload optimistic prefix flow", () => {
  installAppTestHooks();

  it("adds picker uploads under slash-terminated prefixes optimistically", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/uploads/site/", kind: "directory" as const },
    ]);
    const { user } = await renderUploadReady({
      state: { prefix: "configs/" },
      api: {
        chooseUploadPaths,
        startUpload,
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [
            makeObjectRow({
              key: "configs/app.json",
              prefix: request.prefix,
              type: "object",
              size: 100,
              contentType: "application/json",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "site" })).toBeNull();

    await queueUploadFromToolbar(user);

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "configs/",
        paths: ["/tmp/uploads/site/"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(chooseUploadPaths).toHaveBeenCalledOnce();
    const siteRow = within(objectList).getByRole("rowheader", { name: "site" }).closest("tr");
    expect(siteRow).not.toBeNull();
    expect(within(siteRow as HTMLElement).getByText("Prefix")).toBeVisible();
    expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
  });
});
