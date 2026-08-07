/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("diagnostics layout flow", () => {
  installAppTestHooks();

  it("surfaces diagnostics open failures without unhandled rejection", async () => {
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
      await user.click(await screen.findByLabelText("Open diagnostics"));

      expect(api.setLayout).toHaveBeenCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Open diagnostics failed: Layout store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument();
      expect(screen.getByLabelText("Open diagnostics")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces diagnostics close failures without closing the panel", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: {
        setLayout: vi.fn(async () => {
          throw new Error("Layout store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      const panel = await screen.findByRole("dialog", { name: "Diagnostics" });
      expect(panel).toHaveAttribute("data-slot", "sheet-content");
      expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Close" }));

      expect(api.setLayout).toHaveBeenCalledWith(
        expect.objectContaining({ diagnosticsOpen: false }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Close diagnostics failed: Layout store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByRole("dialog", { name: "Diagnostics" })).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
