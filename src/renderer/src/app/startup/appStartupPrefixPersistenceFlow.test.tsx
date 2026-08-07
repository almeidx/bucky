/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import { trackUnhandledRejections } from "./appStartupFlowTestHelpers.js";

describe("Bucky renderer startup prefix persistence flow", () => {
  installAppTestHooks();

  it("surfaces startup prefix state persistence failures without unhandled rejection", async () => {
    const rejectionTracker = trackUnhandledRejections();
    const updateTab = vi.fn<BuckyApi["updateTab"]>(async () => {
      throw new Error("State store unavailable.");
    });
    try {
      await renderWithMockApi({ api: { updateTab } });

      expect(await screen.findByText("manifest.json")).toBeInTheDocument();
      expect(
        screen.getAllByText("Prefix state update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await nextTick();
      expect(rejectionTracker.unhandled).toEqual([]);
    } finally {
      rejectionTracker.stop();
    }
  });
});
