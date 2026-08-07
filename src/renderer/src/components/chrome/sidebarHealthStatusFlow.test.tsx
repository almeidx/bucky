/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("sidebar health status flow", () => {
  installAppTestHooks();

  it("renders connection and bucket health as visible labels", async () => {
    const healthError: NormalizedError = {
      category: "signature",
      title: "Signature mismatch",
      message: "The request signature did not match.",
      hint: "Check the access key, secret key, region, and addressing mode.",
    };
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const listBuckets = vi.fn(async () => [
      {
        name: "manual-archive",
        status: "unverified" as const,
        manuallyPinned: true,
      },
      {
        name: "blocked-data",
        status: "error" as const,
        manuallyPinned: false,
        error: {
          category: "access-denied" as const,
          title: "Access denied",
          message: "Access denied while validating bucket.",
          hint: "Check the bucket policy.",
        },
      },
    ]);

    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            status: "error",
            lastValidation: {
              ok: false,
              checkedAt: "2026-06-06T00:00:00.000Z",
              message: "Validation failed.",
              error: healthError,
            },
          },
        ],
      },
      api: { listBuckets },
    });

    const connectionRow = await screen.findByRole("button", { name: "Select connection AWS" });
    expect(connectionRow).toHaveTextContent("AKIA...TEST");
    expect(connectionRow).toHaveTextContent("The request signature did not match.");
    expect(connectionRow).toHaveAccessibleDescription(
      "AWS S3 · us-east-1 · AKIA...TEST · The request signature did not match. error",
    );

    const pinnedBucket = await screen.findByRole("button", { name: "Open bucket manual-archive" });
    expect(pinnedBucket).toHaveTextContent("pinned");
    expect(pinnedBucket).toHaveAccessibleDescription("pinned unverified");
    const pinnedDescriptionIds = pinnedBucket.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(pinnedDescriptionIds).toHaveLength(2);
    expect(document.getElementById(pinnedDescriptionIds[0] ?? "")).toHaveTextContent("pinned");
    expect(
      within(pinnedBucket.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: unverified",
      ),
    ).toHaveTextContent("unverified");

    const errorBucket = await screen.findByRole("button", { name: "Open bucket blocked-data" });
    expect(errorBucket).toHaveTextContent("Access denied while validating bucket.");
    expect(errorBucket).toHaveAccessibleDescription("Access denied while validating bucket. error");
    expect(
      within(errorBucket.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
  });

  it("describes a bucket with no supporting summary by status alone", async () => {
    await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          {
            name: "plain-data",
            status: "verified" as const,
            manuallyPinned: false,
          },
        ]),
      },
    });

    const bucketRow = await screen.findByRole("button", { name: "Open bucket plain-data" });
    expect(bucketRow).toHaveAccessibleDescription("verified");
    expect(bucketRow.getAttribute("aria-describedby")?.split(" ")).toHaveLength(1);
  });

  it("falls back to validation messages for connection error details", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;

    await renderWithMockApi({
      config: {
        connections: [
          {
            ...connection,
            status: "error",
            lastValidation: {
              ok: false,
              checkedAt: "2026-06-06T00:00:00.000Z",
              message: "Validation failed without provider detail.",
            },
          },
        ],
      },
    });

    const connectionRow = await screen.findByRole("button", { name: "Select connection AWS" });
    expect(connectionRow).toHaveTextContent("Validation failed without provider detail.");
  });
});
