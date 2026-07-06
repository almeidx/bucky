import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { renderWithMockApi } from "../../test/appTestHarness.js";

export async function renderTwoBucketSidebar(): Promise<{
  api: BuckyApi;
  listPrefix: ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>>;
}> {
  const listBuckets = vi.fn<BuckyApi["listBuckets"]>(async () => [
    { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    { name: "logs", status: "verified" as const, manuallyPinned: false },
  ]);
  const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.bucket}/item.json`,
        type: "object" as const,
        key: "item.json",
        displayName: `${request.bucket}-item.json`,
        size: 128,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
  const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
  return { api, listPrefix };
}
