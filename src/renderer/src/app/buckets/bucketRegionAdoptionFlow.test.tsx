/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  findRegionAdoptionPrompt,
  makeRegionMismatchError,
} from "./bucketRegionAdoptionFlowTestHelpers.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("bucket region adoption flow", () => {
  installAppTestHooks();

  it("prompts to adopt a detected bucket region and retries direct S3 URI path jumps", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError();
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(regionError)
      .mockResolvedValueOnce({
        bucket: "reports",
        prefix: "archive/",
        selectedKey: "archive/report.csv",
        treatedAs: "object" as const,
        rows: {
          bucket: "reports",
          prefix: "archive/",
          rows: [
            {
              id: "object:archive/report.csv",
              type: "object" as const,
              key: "archive/report.csv",
              displayName: "report.csv",
              size: 256,
            },
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        },
      });
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "reports", status: "verified" as const, manuallyPinned: true },
    ]);
    const { api } = await renderWithMockApi({ api: { directJump, listBuckets } });
    await screen.findByText("manifest.json");

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(connectionId, "reports", "eu-west-1"),
    );
    await waitFor(() => expect(directJump).toHaveBeenCalledTimes(2));
    expect(directJump).toHaveBeenLastCalledWith(
      connectionId,
      "example-backups",
      "s3://reports/archive/report.csv",
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "reports",
          prefix: "archive/",
          selectedKeys: ["archive/report.csv"],
        }),
      ),
    );
    expect(await screen.findByText("report.csv")).toBeInTheDocument();
  });

  it("prompts to adopt a detected bucket region and retries the prefix load", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError();
    const listPrefix = vi
      .fn()
      .mockRejectedValueOnce(regionError)
      .mockResolvedValueOnce({
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:manifest.json",
            type: "object" as const,
            key: "manifest.json",
            displayName: "manifest.json",
            size: 3481,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });
});
