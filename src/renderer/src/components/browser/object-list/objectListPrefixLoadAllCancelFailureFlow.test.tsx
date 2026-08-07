/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
  deferred,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  createCancelableLoadAllListPrefix,
  lateLoadAllPageResult,
  startCancelableLoadAll,
} from "./objectListPrefixLoadAllCancellationFlowTestHelpers.js";
import { type ListPrefixResult } from "./objectListPrefixLoadAllFlowTestHelpers.js";

type CancelListPrefixRequest = BuckyApi["cancelListPrefixRequest"];

describe("object list prefix load-all cancel failure flow", () => {
  installAppTestHooks();

  it("surfaces load-all cancellation delivery failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const nextPage = deferred<ListPrefixResult>();
    const listPrefix = createCancelableLoadAllListPrefix(nextPage);
    const { api } = await renderWithMockApi({
      api: {
        listPrefix,
        cancelListPrefixRequest: vi.fn<CancelListPrefixRequest>(async () => {
          throw new Error("Cancel IPC unavailable.");
        }),
      },
    });
    const { requestId, user } = await startCancelableLoadAll(listPrefix);
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Cancel load all rows"));

      expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel load all failed: Cancel IPC unavailable.")).length,
      ).toBeGreaterThan(0);
      await nextTick();
      expect(unhandled).toEqual([]);

      nextPage.resolve(lateLoadAllPageResult());

      expect(await screen.findByText("Load all canceled after 3 loaded.")).toBeInTheDocument();
      expect(screen.queryByText("d.bin")).not.toBeInTheDocument();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
