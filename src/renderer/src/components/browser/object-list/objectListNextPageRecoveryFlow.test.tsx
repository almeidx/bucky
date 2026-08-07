/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError } from "../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeScrollableNearEnd,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object list next-page recovery flow", () => {
  installAppTestHooks();

  it("clears the loading state when next-page prefetch fails", async () => {
    let continuationAttempts = 0;
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        continuationAttempts += 1;
        if (continuationAttempts === 1) {
          throw {
            category: "network",
            title: "Provider offline",
            message: "The provider is offline.",
            hint: "Check the endpoint or network connection.",
          } satisfies NormalizedError;
        }
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:next-page.log",
              type: "object" as const,
              key: "next-page.log",
              displayName: "next-page.log",
              size: 2,
            },
          ],
          isTruncated: false,
          loadedCount: 2,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    expect(await screen.findAllByText("The provider is offline.")).not.toHaveLength(0);
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(bucketButton).toHaveTextContent("The provider is offline.");
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: error",
      ),
    ).toHaveTextContent("error");
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);

    fireEvent.scroll(objectListScroll);

    expect(await screen.findByText("next-page.log")).toBeInTheDocument();
    bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
    expect(
      within(bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
        "Bucket status: verified",
      ),
    ).toHaveTextContent("verified");
    expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(3);
  });

  it("uses a generic fallback when next-page prefetch fails with an unstructured error", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return Promise.reject("provider failed");
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    expect(await screen.findByText("Next page load failed.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });

  it("surfaces plain Error messages when next-page prefetch fails", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        throw new Error("Continuation token expired.");
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:first-page.log",
            type: "object" as const,
            key: "first-page.log",
            displayName: "first-page.log",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 1,
        statusMessage: "Loaded first page.",
      };
    });
    await renderWithMockApi({ api: { listPrefix } });

    await screen.findByText("first-page.log");
    const objectList = screen.getByLabelText("Object list");
    const objectListScroll = makeScrollableNearEnd(objectList);
    fireEvent.scroll(objectListScroll);

    expect(await screen.findByText("Continuation token expired.")).toBeInTheDocument();
    expect(screen.getByText("first-page.log")).toBeInTheDocument();
    expect(screen.getByText("More available")).toBeInTheDocument();
    expect(listPrefix).toHaveBeenCalledTimes(2);
  });
});
