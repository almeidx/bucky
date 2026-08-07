/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list filter persistence failure flow", () => {
  installAppTestHooks();

  it("surfaces filter persistence failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      const filterInput = screen.getByLabelText("Toolbar filter loaded rows");
      fireEvent.change(filterInput, {
        target: { value: "readme" },
      });

      expect(filterInput).toHaveValue("readme");

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({ filterText: "readme" }),
        ),
      );
      expect(
        screen.getAllByText("Filter update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(filterInput).toHaveValue("");
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
