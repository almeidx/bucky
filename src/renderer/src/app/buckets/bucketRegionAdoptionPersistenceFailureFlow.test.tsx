/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("bucket region adoption persistence failure flow", () => {
  installAppTestHooks();

  it("keeps region adoption prompt open when persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError);
    const { api } = await renderWithMockApi({
      api: {
        listPrefix,
        rememberBucketRegion: vi.fn(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();

      await user.click(screen.getByLabelText("Use detected bucket region"));

      await waitFor(() =>
        expect(api.rememberBucketRegion).toHaveBeenCalledWith(
          connectionId,
          "example-backups",
          "eu-west-1",
        ),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText("Bucket region save failed: Config store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByRole("dialog", { name: "Bucket Region dialog" })).toBeInTheDocument();
      expect(listPrefix).toHaveBeenCalledTimes(1);
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not surface region adoption save failures after active tab changes during persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const rememberedRegion = deferred<RendererSnapshot>();
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        rememberBucketRegion: vi.fn(() => rememberedRegion.promise),
      },
    });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      rememberedRegion.reject(new Error("Config store unavailable."));
      await rememberedRegion.promise.catch(() => undefined);
    });

    expect(
      (
        await screen.findAllByText(
          "Bucket region selection changed. Repeat the region adoption to continue.",
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Bucket region save failed: Config store unavailable.")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Bucket Region dialog" })).toBeNull();
    expect(listPrefix).toHaveBeenCalledTimes(1);
  });
});
