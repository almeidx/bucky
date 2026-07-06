import { userEvent } from "@testing-library/user-event";
import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { renderWithMockApi } from "../../test/appTestHarness.js";

export function selectableBuckets(
  ...names: string[]
): Awaited<ReturnType<BuckyApi["listBuckets"]>> {
  return names.map((name) => ({
    name,
    status: "verified",
    manuallyPinned: false,
  }));
}

export function bucketWelcomeListPrefix(): ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>> {
  return vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.bucket}/welcome.txt`,
        type: "object",
        key: "welcome.txt",
        displayName: `${request.bucket}-welcome.txt`,
        size: 18,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
}

export function bucketJsonListPrefix(): ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>> {
  return vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.bucket}.json`,
        type: "object",
        key: `${request.bucket}.json`,
        displayName: `${request.bucket}.json`,
        size: 10,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
}

export async function renderBucketSelectionReady(
  options: Parameters<typeof renderWithMockApi>[0] = {},
) {
  const result = await renderWithMockApi(options);
  const user = userEvent.setup();

  return { ...result, user };
}
