/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick } from "../../../test/appTestHarness.js";
import {
  expectStartupPrefixCanceled,
  lateStartupPrefixResult,
  startCancelableStartupPrefix,
} from "./objectListPrefixStartupCancellationFlowTestHelpers.js";

describe("object list startup prefix cancel failure flow", () => {
  installAppTestHooks();

  it("surfaces prefix cancellation delivery failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api, requestId, startupPage, user } = await startCancelableStartupPrefix({
      cancelListPrefixRequest: vi.fn(async () => {
        throw new Error("Cancel IPC unavailable.");
      }),
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Cancel prefix load"));

      expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel prefix load failed: Cancel IPC unavailable.")).length,
      ).toBeGreaterThan(0);
      await nextTick();
      expect(unhandled).toEqual([]);

      await act(async () => {
        startupPage.resolve(lateStartupPrefixResult());
        await startupPage.promise;
      });

      await expectStartupPrefixCanceled();
      expect(screen.queryByText("late.txt")).not.toBeInTheDocument();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
