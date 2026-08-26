/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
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

  it("disables duplicate updates while persistence is pending and applies success", async () => {
    const persistence = Promise.withResolvers<ReturnType<typeof makeActiveTabSwitchSnapshot>>();
    const nextSnapshot = makeActiveTabSwitchSnapshot(makeState({}, { diagnosticsOpen: true }));
    nextSnapshot.config.verboseLogging = true;
    const { api } = await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: { setVerboseLogging: vi.fn(() => persistence.promise) },
    });
    const user = userEvent.setup();
    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });
    const diagnostics = within(panel);
    const verboseLogging = diagnostics.getByRole("switch", { name: "Verbose logging" });

    await user.click(verboseLogging);

    expect(api.setVerboseLogging).toHaveBeenCalledOnce();
    expect(verboseLogging).toHaveAttribute("aria-disabled", "true");
    expect(verboseLogging).not.toBeChecked();
    expect(verboseLogging.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");
    expect(diagnostics.getByRole("status")).toHaveTextContent("Updating…");
    fireEvent.click(verboseLogging);
    expect(api.setVerboseLogging).toHaveBeenCalledOnce();

    await act(async () => {
      persistence.resolve(nextSnapshot);
      await persistence.promise;
    });

    await waitFor(() => expect(verboseLogging).toBeChecked());
    expect(verboseLogging).not.toHaveAttribute("aria-disabled", "true");
    expect(diagnostics.getByText("File logging includes debug details.")).toBeInTheDocument();
  });

  it("surfaces verbose logging toggle failures inside the sheet without unhandled rejection", async () => {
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
      expect(await screen.findByText("File logging includes warnings only.")).toBeInTheDocument();

      const verboseLogging = screen.getByRole("switch", { name: "Verbose logging" });
      expect(verboseLogging).toHaveAttribute("data-slot", "switch");
      expect(verboseLogging.closest('[data-slot="field"]')).toHaveAttribute(
        "data-orientation",
        "horizontal",
      );
      await user.click(verboseLogging);

      expect(api.setVerboseLogging).toHaveBeenCalledWith(true);
      const panel = screen.getByRole("dialog", { name: "Diagnostics" });
      const failure = await within(panel).findByText(
        "Verbose logging update failed: Logger settings unavailable.",
      );
      expect(failure.closest('[role="alert"]')).toBeInTheDocument();
      expect(screen.getByRole("switch", { name: "Verbose logging" })).not.toBeChecked();
      expect(screen.getByText("File logging includes warnings only.")).toBeInTheDocument();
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

    expect(await screen.findByText("File logging includes warnings only.")).toBeInTheDocument();

    await user.click(screen.getByRole("switch", { name: "Verbose logging" }));

    await waitFor(() => expect(api.setVerboseLogging).toHaveBeenCalledWith(true));
    expect(await screen.findByText("File logging includes debug details.")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Verbose logging" })).toBeChecked();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("does not carry a pending verbose failure into a later sheet session", async () => {
    const persistence = Promise.withResolvers<ReturnType<typeof makeActiveTabSwitchSnapshot>>();
    await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      api: { setVerboseLogging: vi.fn(() => persistence.promise) },
    });
    const user = userEvent.setup();
    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });

    await user.click(within(panel).getByRole("switch", { name: "Verbose logging" }));
    await user.click(within(panel).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Open diagnostics" }));
    const reopened = await screen.findByRole("dialog", { name: "Diagnostics" });
    expect(within(reopened).getByRole("button", { name: "Close" })).toHaveFocus();

    await act(async () => {
      persistence.reject(new Error("Logger settings unavailable."));
      await persistence.promise.catch(() => undefined);
    });
    await waitFor(() =>
      expect(within(reopened).getByRole("switch", { name: "Verbose logging" })).toBeEnabled(),
    );
    expect(
      within(reopened).queryByText("Verbose logging update failed: Logger settings unavailable."),
    ).not.toBeInTheDocument();
  });
});
