/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { installAppTestHooks, nextTick } from "../../test/appTestHarness.js";
import {
  renderInProgressPreview,
  textPreview,
} from "./objectPreviewCancellationFlowTestHelpers.js";

describe("object preview cancel action flow", () => {
  installAppTestHooks();

  it("cancels an in-progress object preview", async () => {
    const { api, previewResult, requestId, user } = await renderInProgressPreview();
    expect(
      screen.getByText("Loading preview", { selector: "[data-slot='empty-description']" }),
    ).toBeVisible();

    await user.click(await screen.findByRole("button", { name: "Cancel preview" }));

    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
    expect(
      await screen.findByText("Preview canceled.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument();
    expect(screen.queryByText("Canceling")).not.toBeInTheDocument();

    previewResult.resolve(textPreview("late preview"));

    await waitFor(() => expect(screen.queryByText("late preview")).not.toBeInTheDocument());
  });

  it("surfaces preview cancellation delivery failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api, previewResult, requestId, user } = await renderInProgressPreview({
      cancelPreviewRequest: vi.fn<BuckyApi["cancelPreviewRequest"]>(async () => {
        throw new Error("Preview cancel unavailable.");
      }),
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByRole("button", { name: "Cancel preview" }));

      expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
      expect(
        (await screen.findAllByText("Cancel preview failed: Preview cancel unavailable.")).length,
      ).toBeGreaterThan(0);
      expect(
        screen.getByText("Preview canceled.", {
          selector: "[data-slot='empty-description']",
        }),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);

      previewResult.resolve(textPreview("late preview"));

      await waitFor(() => expect(screen.queryByText("late preview")).not.toBeInTheDocument());
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("ignores late object preview failures after cancellation", async () => {
    const { api, previewResult, requestId, user } = await renderInProgressPreview();

    await user.click(await screen.findByRole("button", { name: "Cancel preview" }));

    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
    expect(
      await screen.findByText("Preview canceled.", {
        selector: "[data-slot='empty-description']",
      }),
    ).toBeInTheDocument();

    await act(async () => {
      previewResult.reject(new Error("Late preview failure."));
      await Promise.resolve();
    });

    expect(screen.queryByText("Late preview failure.")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument(),
    );
  });
});
