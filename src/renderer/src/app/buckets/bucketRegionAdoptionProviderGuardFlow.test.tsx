/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  expectNoRegionAdoptionPrompt,
  makeRegionMismatchError,
} from "./bucketRegionAdoptionFlowTestHelpers.js";
import {
  connectionId,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("bucket region adoption provider guard flow", () => {
  installAppTestHooks();

  it("keeps region adoption inert for R2 path jumps", async () => {
    const user = userEvent.setup();
    const regionError = makeRegionMismatchError({ correctRegion: "us-east-1" });
    const directJump = vi.fn(async () => {
      throw regionError;
    });
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            id: connectionId,
            displayName: "R2",
            provider: "cloudflare-r2",
            endpoint: "https://account.r2.cloudflarestorage.com",
            region: "auto",
            addressing: "path",
            maskedAccessKeyId: "R2...TEST",
            skipTlsVerify: false,
            acceptedHttpWarning: true,
            acceptedTlsWarning: false,
            pinnedBuckets: ["example-backups"],
            bucketRegions: {},
            status: "verified",
            secretStorage: "keyring",
            createdAt: "2026-06-06T00:00:00.000Z",
            updatedAt: "2026-06-06T00:00:00.000Z",
          },
        ],
      },
      api: { directJump },
    });
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "reports/{Enter}");

    expect(
      await screen.findAllByText("The bucket appears to live in a different region."),
    ).not.toHaveLength(0);
    expectNoRegionAdoptionPrompt("us-east-1");
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(directJump).toHaveBeenCalledOnce();
  });

  it("keeps region adoption inert for MinIO prefix refreshes", async () => {
    const user = userEvent.setup();
    const prefixResult = {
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
    };
    const regionError = makeRegionMismatchError();
    const listPrefix = vi
      .fn()
      .mockResolvedValueOnce(prefixResult)
      .mockRejectedValueOnce(regionError);
    const minioConnection = {
      ...makeSnapshot(makeState()).config.connections[0]!,
      displayName: "MinIO",
      provider: "minio" as const,
      endpoint: "https://minio.example.local",
      addressing: "path" as const,
    };
    const { api } = await renderWithMockApi({
      config: { connections: [minioConnection] },
      api: { listPrefix },
    });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));

    expect(
      await screen.findAllByText("The bucket appears to live in a different region."),
    ).not.toHaveLength(0);
    expectNoRegionAdoptionPrompt();
    expect(api.rememberBucketRegion).not.toHaveBeenCalled();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });
});
