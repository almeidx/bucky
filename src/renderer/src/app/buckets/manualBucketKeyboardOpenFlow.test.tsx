/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { fillManualBucketName } from "./manualBucketInputFlowTestHelpers.js";

describe("manual bucket keyboard open flow", () => {
  installAppTestHooks();

  it("opens a manually pinned bucket from the keyboard", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/readme.txt`,
          type: "object" as const,
          key: "readme.txt",
          displayName: "readme.txt",
          size: 6,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
          { name: "datasets", status: "unverified" as const, manuallyPinned: true },
        ]),
        listPrefix,
      },
    });
    const user = userEvent.setup();

    await fillManualBucketName(user, "s3://datasets/folder/file.txt");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "datasets"],
      }),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "datasets",
          prefix: "",
        }),
      ),
    );
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).not.toBeInTheDocument();
    expect(await screen.findByText("readme.txt")).toBeInTheDocument();
  });
});
