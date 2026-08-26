/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  emitNativeMenuCommand,
  makeActiveTabSwitchSnapshot,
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

  it("restores safe focus when a native diagnostics opener disconnects before failure", async () => {
    const persistence = Promise.withResolvers<ReturnType<typeof makeState>>();
    const { api } = await renderWithMockApi({
      api: { setLayout: vi.fn(() => persistence.promise) },
    });
    const nativeFocus = document.createElement("button");
    document.body.append(nativeFocus);
    nativeFocus.focus();

    await emitNativeMenuCommand(api, "toggle-diagnostics");
    await waitFor(() => expect(api.setLayout).toHaveBeenCalledOnce());
    nativeFocus.remove();
    await act(async () => {
      persistence.reject(new Error("Layout store unavailable."));
      await persistence.promise.catch(() => undefined);
    });

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Open diagnostics" })).toHaveFocus(),
    );
    expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument();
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
      expect(
        await within(panel).findByText("Close diagnostics failed: Layout store unavailable."),
      ).toBeInTheDocument();
      expect(
        within(panel)
          .getByText("Close diagnostics failed: Layout store unavailable.")
          .closest('[role="alert"]'),
      ).toBeInTheDocument();
      expect(within(panel).getByRole("button", { name: "Close" })).toHaveFocus();
      expect(screen.getByRole("dialog", { name: "Diagnostics" })).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("suppresses duplicate close requests while persistence is pending", async () => {
    const persistence = Promise.withResolvers<ReturnType<typeof makeState>>();
    const { api } = await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: { setLayout: vi.fn(() => persistence.promise) },
    });
    const user = userEvent.setup();
    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });
    const close = within(panel).getByRole("button", { name: "Close" });

    await user.click(close);
    await user.click(close);
    await user.keyboard("{Escape}");

    expect(api.setLayout).toHaveBeenCalledOnce();
    expect(panel).toBeInTheDocument();
    expect(panel).toHaveAttribute("data-open");
    expect(close).toHaveFocus();

    await act(async () => {
      persistence.resolve(makeState({}, { diagnosticsOpen: false }));
      await persistence.promise;
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument(),
    );
  });

  it("keeps a close failure visible when an in-flight verbose update settles", async () => {
    const closePersistence = Promise.withResolvers<ReturnType<typeof makeState>>();
    const verbosePersistence =
      Promise.withResolvers<ReturnType<typeof makeActiveTabSwitchSnapshot>>();
    const nextSnapshot = makeActiveTabSwitchSnapshot(makeState({}, { diagnosticsOpen: true }));
    nextSnapshot.config.verboseLogging = true;
    await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: {
        setLayout: vi.fn(() => closePersistence.promise),
        setVerboseLogging: vi.fn(() => verbosePersistence.promise),
      },
    });
    const user = userEvent.setup();
    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });

    await user.click(within(panel).getByRole("switch", { name: "Verbose logging" }));
    await user.click(within(panel).getByRole("button", { name: "Close" }));
    await act(async () => {
      closePersistence.reject(new Error("Layout store unavailable."));
      await closePersistence.promise.catch(() => undefined);
    });
    expect(
      await within(panel).findByText("Close diagnostics failed: Layout store unavailable."),
    ).toBeInTheDocument();

    await act(async () => {
      verbosePersistence.resolve(nextSnapshot);
      await verbosePersistence.promise;
    });
    expect(
      within(panel).getByText("Close diagnostics failed: Layout store unavailable."),
    ).toBeInTheDocument();
  });

  it("focuses the setting on open and returns focus to the toolbar opener after Escape", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const opener = await screen.findByLabelText("Open diagnostics");

    await user.click(opener);

    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });
    expect(within(panel).getByRole("switch", { name: "Verbose logging" })).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument(),
    );
    expect(opener).toHaveFocus();
  });
});
