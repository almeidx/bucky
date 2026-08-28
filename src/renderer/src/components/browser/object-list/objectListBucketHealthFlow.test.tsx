/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError } from "../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeScrollableNearEnd,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  prefixResult,
  startupRow,
  type ListPrefixResult,
} from "./objectListPrefixListingFlowTestHelpers.js";

installAppTestHooks();

const providerOffline: NormalizedError = {
  category: "network",
  title: "Provider offline",
  message: "The provider is offline.",
  hint: "Check the endpoint or network connection.",
};

function manifestPage(): ListPrefixResult {
  return prefixResult([startupRow("manifest.json", 3481)]);
}

function truncatedFirstPage(): ListPrefixResult {
  return {
    ...prefixResult([startupRow("first-page.log", 1)]),
    continuationToken: "page-2",
    isTruncated: true,
    statusMessage: "Loaded first page.",
  };
}

function lastNextPage(): ListPrefixResult {
  return { ...prefixResult([startupRow("next-page.log", 2)]), loadedCount: 2 };
}

function bucketMenuItem(): HTMLElement {
  const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
  return bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement;
}

function expectBucketStatus(status: "verified" | "error"): void {
  const indicator = within(bucketMenuItem()).getByLabelText(`Bucket status: ${status}`);
  expect(indicator).toHaveTextContent(status);
  expect(indicator.querySelector(`[data-bucket-status-icon="${status}"]`)).toBeVisible();
}

function failingContinuationListPrefix() {
  let continuationAttempts = 0;
  return vi.fn<BuckyApi["listPrefix"]>(async (request) => {
    if (request.continuationToken) {
      continuationAttempts += 1;
      if (continuationAttempts === 1) {
        throw providerOffline;
      }
      return lastNextPage();
    }
    return truncatedFirstPage();
  });
}

type BucketHealthScenario = {
  listPrefix: ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>>;
  triggerLoad: () => Promise<void>;
};

const bucketHealthOperations = [
  {
    operation: "prefix refresh",
    providerMessageVisible: true,
    initialRow: "manifest.json",
    recoveredRow: "manifest.json",
    continuationToken: undefined,
    start: async (): Promise<BucketHealthScenario> => {
      const listPrefix = vi
        .fn<BuckyApi["listPrefix"]>()
        .mockResolvedValueOnce(manifestPage())
        .mockRejectedValueOnce(providerOffline)
        .mockResolvedValueOnce(manifestPage());
      await renderWithMockApi({ api: { listPrefix } });
      await screen.findByText("manifest.json");
      return {
        listPrefix,
        triggerLoad: async () => {
          fireEvent.click(screen.getByRole("button", { name: "Refresh objects" }));
        },
      };
    },
  },
  {
    operation: "next-page prefetch",
    providerMessageVisible: false,
    initialRow: "first-page.log",
    recoveredRow: "next-page.log",
    continuationToken: "page-2",
    start: async (): Promise<BucketHealthScenario> => {
      const listPrefix = failingContinuationListPrefix();
      await renderWithMockApi({ api: { listPrefix } });
      await screen.findByText("first-page.log");
      const objectListScroll = makeScrollableNearEnd(screen.getByLabelText("Object list"));
      let triggerCount = 0;
      return {
        listPrefix,
        triggerLoad: async () => {
          triggerCount += 1;
          if (triggerCount === 1) {
            fireEvent.scroll(objectListScroll);
          } else {
            fireEvent.click(screen.getByRole("button", { name: "Retry loading more objects" }));
          }
        },
      };
    },
  },
  {
    operation: "load all rows",
    providerMessageVisible: true,
    initialRow: "first-page.log",
    recoveredRow: "next-page.log",
    continuationToken: "page-2",
    start: async (): Promise<BucketHealthScenario> => {
      const listPrefix = failingContinuationListPrefix();
      await renderWithMockApi({ api: { listPrefix } });
      await screen.findByText("first-page.log");
      return {
        listPrefix,
        triggerLoad: async () => {
          fireEvent.click(screen.getByRole("button", { name: "Load all rows" }));
          const dialog = await screen.findByRole("dialog", { name: "Load All Rows" });
          fireEvent.click(within(dialog).getByRole("button", { name: "Load all rows" }));
        },
      };
    },
  },
] as const;

describe("object list bucket health flow", () => {
  it.each(bucketHealthOperations)(
    "marks the active bucket erroring when $operation fails and clears it on recovery",
    async ({ continuationToken, initialRow, providerMessageVisible, recoveredRow, start }) => {
      const { listPrefix, triggerLoad } = await start();

      expect(screen.getByText(initialRow)).toBeInTheDocument();
      expectBucketStatus("verified");

      await triggerLoad();

      await waitFor(() => expectBucketStatus("error"));
      expect(screen.queryAllByText("The provider is offline.").length > 0).toBe(
        providerMessageVisible,
      );
      expect(
        screen.getByRole("button", { name: "Open bucket example-backups" }),
      ).not.toHaveTextContent("The provider is offline.");
      expect(screen.getByText(initialRow)).toBeInTheDocument();
      expect(listPrefix.mock.calls[1]?.[0].continuationToken).toBe(continuationToken);

      await triggerLoad();

      await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(3));
      expect(await screen.findByText(recoveredRow)).toBeInTheDocument();
      expectBucketStatus("verified");
      expect(
        within(screen.getByRole("button", { name: "Open bucket example-backups" })).queryByText(
          "The provider is offline.",
        ),
      ).not.toBeInTheDocument();
      expect(listPrefix.mock.calls[2]?.[0].continuationToken).toBe(continuationToken);
    },
  );

  it("surfaces throttling prefix refresh failures as bucket health errors", async () => {
    const listPrefix = vi
      .fn<BuckyApi["listPrefix"]>()
      .mockResolvedValueOnce(manifestPage())
      .mockRejectedValueOnce({
        category: "throttling",
        title: "Provider throttled the request",
        message: "The provider is slowing requests down.",
        hint: "Bucky will back off through the SDK retry policy; retry later if the operation fails.",
        httpStatus: 429,
        providerRequestId: "REQ-RATE-LIMIT",
        retryCount: 2,
      } satisfies NormalizedError);
    await renderWithMockApi({ api: { listPrefix } });

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Refresh objects" }));

    expect(await screen.findAllByText("The provider is slowing requests down.")).not.toHaveLength(
      0,
    );
    expect(
      screen.getByRole("button", { name: "Open bucket example-backups" }),
    ).not.toHaveTextContent("The provider is slowing requests down.");
    expectBucketStatus("error");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
  });
});
