/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick } from "../../../test/appTestHarness.js";
import {
  expectFirstPageStillPending,
  lateNextPageResult,
  startCancelableNextPage,
} from "./objectListNextPageCancellationFlowTestHelpers.js";

describe("object list next-page cancel failure flow", () => {
  installAppTestHooks();

  it("surfaces next-page cancellation delivery failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api, nextPage, requestId, user } = await startCancelableNextPage({
      cancelListPrefixRequest: vi.fn(async () => {
        throw new Error("Cancel IPC unavailable.");
      }),
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Cancel next page load"));

      expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel next page load failed: Cancel IPC unavailable."))
          .length,
      ).toBeGreaterThan(0);
      await nextTick();
      expect(unhandled).toEqual([]);

      nextPage.resolve(lateNextPageResult());

      expect(await screen.findByText("Next page load canceled.")).toBeInTheDocument();
      expectFirstPageStillPending();
      expect(screen.queryByLabelText("Cancel next page load")).not.toBeInTheDocument();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
