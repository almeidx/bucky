/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("workspace inspector flow", () => {
  installAppTestHooks();

  it("routes global shortcuts from non-element event targets", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");

    await waitFor(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "i", ctrlKey: true }));
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      );
    });
  });

  it("toggles the inspector from the toolbar button", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const toggleButton = await screen.findByRole("button", { name: "Hide inspector" });
    const inspectorPane = document.querySelector("aside.inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    expect(inspectorPane).not.toHaveAttribute("aria-hidden");
    expect(toggleButton).toHaveAttribute("aria-pressed", "true");

    await user.click(toggleButton);

    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );
    await waitFor(() => expect(document.querySelector("aside.inspector")).not.toBeInTheDocument());
    expect(toggleButton).toHaveAttribute("aria-pressed", "false");
    expect(toggleButton).toHaveAccessibleName("Show inspector");
  });

  it("surfaces inspector toggle failures without unhandled rejection", async () => {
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
      const toggleButton = await screen.findByRole("button", { name: "Hide inspector" });
      const inspectorPane = document.querySelector("aside.inspector");
      expect(inspectorPane).toBeInstanceOf(HTMLElement);
      expect(inspectorPane).not.toHaveAttribute("aria-hidden");
      expect(toggleButton).toHaveAttribute("aria-pressed", "true");

      await user.click(toggleButton);

      expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ inspectorOpen: false }));
      await waitFor(() =>
        expect(
          screen.getAllByText("Inspector layout update failed: Layout store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(inspectorPane).not.toHaveAttribute("aria-hidden");
      expect(toggleButton).toHaveAttribute("aria-pressed", "true");
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not restore stale active tabs after delayed layout persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const layoutUpdate = Promise.withResolvers<AppState>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        setLayout: vi.fn(() => layoutUpdate.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Hide inspector" }));

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      layoutUpdate.resolve({
        ...initialState,
        layout: {
          ...initialState.layout,
          inspectorOpen: false,
        },
      });
      await layoutUpdate.promise;
    });

    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();
  });
});
