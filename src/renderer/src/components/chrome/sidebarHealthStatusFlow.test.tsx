/* @vitest-environment jsdom */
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
    expect(connectionRow).toHaveTextContent("AKIA...TEST · error");
    expect(connectionRow).toHaveTextContent("The request signature did not match.");

    const pinnedBucket = await screen.findByRole("button", { name: "Open bucket manual-archive" });
    expect(pinnedBucket).toHaveTextContent("pinned");
    expect(
      within(pinnedBucket.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: unverified",
      ),
    ).toHaveTextContent("unverified");

    const errorBucket = await screen.findByRole("button", { name: "Open bucket blocked-data" });
    expect(errorBucket).toHaveTextContent("Access denied while validating bucket.");
    expect(
      within(errorBucket.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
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
