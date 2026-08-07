/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("diagnostics verbose logging flow", () => {
  installAppTestHooks();

  it("surfaces verbose logging toggle failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        setVerboseLogging: vi.fn(async () => {
          throw new Error("Logger settings unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("Open diagnostics"));
      expect(await screen.findByText("Only warnings are written.")).toBeInTheDocument();

      const verboseLogging = screen.getByRole("switch", { name: "Verbose logging" });
      expect(verboseLogging).toHaveAttribute("data-slot", "switch");
      expect(verboseLogging.closest('[data-slot="field"]')).toHaveAttribute(
        "data-orientation",
        "horizontal",
      );
      await user.click(verboseLogging);

      expect(api.setVerboseLogging).toHaveBeenCalledWith(true);
      expect(
        await screen.findByText("Verbose logging update failed: Logger settings unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Verbose logging" })).not.toBeChecked();
      expect(screen.getByText("Only warnings are written.")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after verbose logging persistence", async () => {
    const staleSnapshot = makeActiveTabSwitchSnapshot(makeState({}, { diagnosticsOpen: true }));
    staleSnapshot.config.verboseLogging = true;
    const { api } = await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: {
        setVerboseLogging: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    expect(await screen.findByText("Only warnings are written.")).toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Verbose logging" }));

    await waitFor(() => expect(api.setVerboseLogging).toHaveBeenCalledWith(true));
    expect(await screen.findByText("Debug log lines are enabled.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Verbose logging" })).toBeChecked();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });
});
