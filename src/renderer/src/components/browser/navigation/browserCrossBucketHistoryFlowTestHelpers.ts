import { screen, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState } from "../../../../../shared/types.js";
import { connectionId, renderWithMockApi } from "../../../test/appTestHarness.js";

type ListBuckets = BuckyApi["listBuckets"];
type ListPrefix = BuckyApi["listPrefix"];
type CrossBucketListBuckets =
  | ReturnType<typeof successfulReportsBucketDiscovery>
  | ReturnType<typeof discoveryDeniedBucketList>;

export function reportsBackHistoryState(): Partial<BrowseTabState> {
  return {
    bucket: "reports",
    prefix: "archive/",
    historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
    historyForward: [],
    loaded: true,
  };
}

export function exampleForwardHistoryState(): Partial<BrowseTabState> {
  return {
    bucket: "example-backups",
    prefix: "",
    historyBack: [],
    historyForward: [{ connectionId, bucket: "reports", prefix: "archive/" }],
    loaded: true,
  };
}

export function successfulReportsBucketDiscovery() {
  return vi.fn<ListBuckets>(async () => [
    { name: "reports", status: "verified", manuallyPinned: false },
  ]);
}

export function discoveryDeniedBucketList() {
  return vi.fn<ListBuckets>(async () => {
    throw new Error("Bucket discovery denied.");
  });
}

export function crossBucketHistoryListPrefix() {
  return vi.fn<ListPrefix>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows:
      request.bucket === "reports"
        ? [
            {
              id: "object:archive/quarter.csv",
              type: "object" as const,
              key: "archive/quarter.csv",
              displayName: "quarter.csv",
              size: 128,
            },
          ]
        : [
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
  }));
}

export function resetCrossBucketHistoryMocks({
  api,
  listBuckets,
  listPrefix,
}: {
  api: BuckyApi;
  listBuckets: CrossBucketListBuckets;
  listPrefix: ReturnType<typeof crossBucketHistoryListPrefix>;
}): void {
  vi.mocked(api.updateTab).mockClear();
  listBuckets.mockClear();
  listPrefix.mockClear();
}

export async function renderCrossBucketHistoryAt(
  state: Partial<BrowseTabState>,
  listBuckets: CrossBucketListBuckets,
  initialRow: string,
): Promise<{
  api: BuckyApi;
  listBuckets: CrossBucketListBuckets;
  listPrefix: ReturnType<typeof crossBucketHistoryListPrefix>;
  user: UserEvent;
}> {
  const listPrefix = crossBucketHistoryListPrefix();
  const { api } = await renderWithMockApi({ state, api: { listBuckets, listPrefix } });
  const user = userEvent.setup();

  await screen.findByText(initialRow);
  await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
  resetCrossBucketHistoryMocks({ api, listBuckets, listPrefix });

  return { api, listBuckets, listPrefix, user };
}
