import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { deferred, renderWithMockApi } from "../../test/appTestHarness.js";

export function trackUnhandledRejections(): {
  readonly unhandled: unknown[];
  stop(): void;
} {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);

  return {
    unhandled,
    stop: () => process.off("unhandledRejection", onUnhandled),
  };
}

export async function renderPendingStartup(): Promise<
  ReturnType<typeof deferred<RendererSnapshot>>
> {
  const snapshotRequest = deferred<RendererSnapshot>();
  await renderWithMockApi({
    api: { snapshot: vi.fn<BuckyApi["snapshot"]>(() => snapshotRequest.promise) },
  });
  return snapshotRequest;
}
