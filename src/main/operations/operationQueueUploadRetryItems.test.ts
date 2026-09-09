import { describe, expect, it, vi } from "vitest";
import type { OperationDetail } from "../../shared/types.js";
import type { UploadPlanItem } from "./operationQueueUploadDiscovery.js";
import type { UploadOperationRetryContext } from "./operationQueueUploadOperationTypes.js";
import {
  createUploadRetryItemRecorder,
  uploadRetryItemsFromFailedDetails,
} from "./operationQueueUploadRetryItems.js";

describe("upload retry item retention", () => {
  it("retains only failures recorded during the current attempt", () => {
    const previous = { path: "/old", key: "old", size: 1 };
    const current = { path: "/new", key: "new", size: 2 };
    const context = { attemptedItems: [previous] };
    const record = createUploadRetryItemRecorder(context);

    record(current);
    record({ ...current });

    expect(context.attemptedItems).toEqual([current]);
  });

  it("sends failures to the archive without accumulating fallback retry items", () => {
    const rememberFailedItem = vi.fn<(item: UploadPlanItem) => void>();
    const context: UploadOperationRetryContext = { attemptedItems: [], rememberFailedItem };
    const record = createUploadRetryItemRecorder(context);
    for (let index = 0; index < 2_000; index += 1) {
      record({ path: `/${index}`, key: `${index}`, size: 1 });
    }

    expect(rememberFailedItem).toHaveBeenCalledTimes(2_000);
    expect(context.attemptedItems).toEqual([]);
  });

  it("matches a large failed report to retry items and preserves first-match semantics", () => {
    const items = Array.from({ length: 2_000 }, (_, index) => ({
      path: `/${index}`,
      key: `${index}`,
      size: index,
    }));
    const details: OperationDetail[] = items.map((item) => ({
      key: item.key,
      status: "failed",
      message: "Upload failed",
    }));
    const duplicate = { ...items[0]!, path: "/duplicate" };

    expect(
      uploadRetryItemsFromFailedDetails(
        [...items, duplicate],
        [...details, { key: "missing", status: "failed", message: "Missing retry item" }],
      ),
    ).toEqual(items);
  });
});
