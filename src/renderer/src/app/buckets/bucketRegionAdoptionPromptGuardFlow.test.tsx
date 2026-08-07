/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  expectNoRegionAdoptionPrompt,
  findRegionAdoptionPrompt,
  makeRegionMismatchError,
} from "./bucketRegionAdoptionFlowTestHelpers.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("bucket region adoption prompt guard flow", () => {
  installAppTestHooks();

  it("does not repeat region adoption when a direct path retry reports another region", async () => {
    const user = userEvent.setup();
    const firstRegionError = makeRegionMismatchError();
    const secondRegionError = makeRegionMismatchError({ correctRegion: "ap-southeast-2" });
    const directJump = vi
      .fn()
      .mockRejectedValueOnce(firstRegionError)
      .mockRejectedValueOnce(secondRegionError);
    const { api } = await renderWithMockApi({ api: { directJump } });
    await screen.findByText("manifest.json");

    await user.type(
      screen.getByLabelText("Path or S3 URI"),
      "s3://reports/archive/report.csv{Enter}",
    );

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() => expect(directJump).toHaveBeenCalledTimes(2));
    expect(api.rememberBucketRegion).toHaveBeenCalledTimes(1);
    expectNoRegionAdoptionPrompt("ap-southeast-2");
  });

  it("does not repeat region adoption when a prefix retry reports another region", async () => {
    const user = userEvent.setup();
    const firstRegionError = makeRegionMismatchError();
    const secondRegionError = makeRegionMismatchError({ correctRegion: "ap-southeast-2" });
    const listPrefix = vi
      .fn()
      .mockRejectedValueOnce(firstRegionError)
      .mockRejectedValueOnce(secondRegionError);
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    expect(await findRegionAdoptionPrompt()).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
    expect(api.rememberBucketRegion).toHaveBeenCalledTimes(1);
    expectNoRegionAdoptionPrompt("ap-southeast-2");
  });

  it("does not prompt when a region mismatch omits a usable detected region", async () => {
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Retry after checking the bucket region.",
      correctRegion: "   ",
    };
    const listPrefix = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledOnce());
    expect(await screen.findAllByText("Refresh to load.")).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledOnce();
  });

  it("does not prompt when a detected bucket region is already remembered", async () => {
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const listPrefix = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            id: connectionId,
            displayName: "AWS",
            provider: "aws-s3",
            endpoint: "https://s3.amazonaws.com",
            region: "us-east-1",
            addressing: "virtual",
            maskedAccessKeyId: "AKIA...TEST",
            skipTlsVerify: false,
            acceptedHttpWarning: true,
            acceptedTlsWarning: false,
            pinnedBuckets: ["example-backups"],
            bucketRegions: { "example-backups": "eu-west-1" },
            status: "verified",
            secretStorage: "keyring",
            createdAt: "2026-06-06T00:00:00.000Z",
            updatedAt: "2026-06-06T00:00:00.000Z",
          },
        ],
      },
      api: { listPrefix },
    });

    await waitFor(() => expect(listPrefix).toHaveBeenCalledOnce());
    expect(await screen.findAllByText("Refresh to load.")).not.toHaveLength(0);
    expect(screen.queryByText(/provider reports eu-west-1/u)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Use detected bucket region")).not.toBeInTheDocument();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledOnce();
  });
});
