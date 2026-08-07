/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  renderWithMockApi,
  runPaletteCommand,
} from "../../test/appTestHarness.js";

describe("command palette workspace actions flow", () => {
  installAppTestHooks();

  it("runs workspace commands from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await runPaletteCommand(user, "Focus Path Bar", "focus");
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

    await runPaletteCommand(user, "Toggle Inspector", "inspector");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );

    await runPaletteCommand(user, "Toggle Transfers", "transfers");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Open Diagnostics", "diagnostics");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      ),
    );
    const diagnostics = await screen.findByRole("dialog", { name: "Diagnostics" });
    expect(diagnostics).toBeInTheDocument();
    await user.click(within(diagnostics).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: false }),
      ),
    );
    await waitFor(() => {
      const diagnostics = screen.queryByLabelText("Diagnostics");
      expect(diagnostics?.hasAttribute("data-closed") ?? true).toBe(true);
    });

    vi.mocked(api.updateTab).mockClear();
    await runPaletteCommand(user, "New Tab", "new tab");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          loaded: false,
          prefix: "",
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
    expect(newTab).toBeDefined();

    vi.mocked(api.closeTab).mockClear();
    await runPaletteCommand(user, "Close Tab", "close tab");
    await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
  });
});
