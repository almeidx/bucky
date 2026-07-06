import { vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState } from "../../../../../shared/types.js";
import { connectionId, makeState, nextTick } from "../../../test/appTestHarness.js";

type ListPrefix = BuckyApi["listPrefix"];

export function historyBackState(): AppState {
  return makeState({
    prefix: "configs/",
    historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
    historyForward: [],
    selectedKeys: ["configs/item.json"],
    sort: { column: "name", direction: "desc", complete: true },
    loaded: true,
  });
}

export function historyForwardState(): AppState {
  return makeState({
    prefix: "",
    historyBack: [],
    historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
    selectedKeys: ["root-item.json"],
    sort: { column: "name", direction: "desc", complete: true },
    loaded: true,
  });
}

export function historyListPrefix() {
  return vi.fn<ListPrefix>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows:
      request.prefix === "configs/"
        ? [
            {
              id: "object:configs/item.json",
              type: "object" as const,
              key: "configs/item.json",
              displayName: "item.json",
              size: 128,
            },
          ]
        : [
            {
              id: "object:root-item.json",
              type: "object" as const,
              key: "root-item.json",
              displayName: "root-item.json",
              size: 256,
            },
          ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
}

export function captureUnhandledRejections() {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);

  return {
    get unhandled() {
      return unhandled;
    },
    dispose() {
      process.off("unhandledRejection", onUnhandled);
    },
  };
}

export async function flushUnhandledRejections(): Promise<void> {
  await nextTick();
}
