/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list refresh persistence flow", () => {
  installAppTestHooks();

  it("surfaces refresh state persistence failures without marking the bucket erroring", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByRole("button", { name: "Refresh" }));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: "example-backups",
            loaded: true,
            selectedKeys: [],
            selectedRowIds: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("Prefix state update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
      expect(
        within(
          bucketButton.closest('[data-slot="sidebar-menu-item"]') as HTMLElement,
        ).getByLabelText("Bucket status: verified"),
      ).toHaveTextContent("verified");
      expect(within(bucketButton).queryByText("State store unavailable.")).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
