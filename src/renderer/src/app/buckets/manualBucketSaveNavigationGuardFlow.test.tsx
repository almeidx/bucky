/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { saveAndOpenManualBucket } from "./manualBucketGuardFlowTestHelpers.js";

describe("manual bucket save navigation guard flow", () => {
  installAppTestHooks();

  it("keeps manual bucket saves when save-and-open navigation persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    vi.mocked(api.listPrefix).mockClear();
    process.on("unhandledRejection", onUnhandled);
    try {
      await saveAndOpenManualBucket(user, "logs");

      await waitFor(() =>
        expect(api.updateConnection).toHaveBeenCalledWith({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText(
            "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
          ).length,
        ).toBeGreaterThan(0),
      );
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "logs", prefix: "" }),
      );
      expect(screen.queryByRole("dialog", { name: "Manual Bucket" })).not.toBeInTheDocument();
      expect(screen.queryByText("Manual bucket save failed: State store unavailable.")).toBeNull();
      expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
