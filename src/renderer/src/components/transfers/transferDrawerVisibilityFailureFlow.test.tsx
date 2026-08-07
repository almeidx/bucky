/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  expectTogglePressed,
  toggleTransfersButtonName,
  transfersRegionName,
} from "./transferDrawerVisibilityFlowTestHelpers.js";

describe("transfer drawer visibility failure flow", () => {
  installAppTestHooks();

  it("surfaces transfer drawer toggle failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        setLayout: vi.fn(async () => {
          throw new Error("Layout store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      expect(await screen.findByRole("region", { name: transfersRegionName })).toBeVisible();
      await expectTogglePressed(true);

      await user.click(screen.getByRole("button", { name: toggleTransfersButtonName }));

      expect(api.setLayout).toHaveBeenCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Transfer drawer layout update failed: Layout store unavailable.")
            .length,
        ).toBeGreaterThan(0),
      );
      expect(await screen.findByRole("region", { name: transfersRegionName })).toBeVisible();
      await expectTogglePressed(true);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
