/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "../ui/tooltip.js";
import { WorkspaceToolbarViewControls } from "./WorkspaceToolbarViewControls.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceToolbarViewControls", () => {
  it("groups the independently controlled workspace view toggles", async () => {
    const onOpenDiagnostics = vi.fn<() => void>();
    const onToggleInspector = vi.fn<() => void>();
    const onToggleTransfers = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <WorkspaceToolbarViewControls
          model={{
            inspectorButton: {
              ariaLabel: "Toggle inspector",
              disabled: false,
              pressed: true,
              tooltip: "Toggle inspector",
            },
            transferButton: {
              ariaLabel: "Toggle transfers",
              disabled: false,
              pressed: false,
              tooltip: "Toggle transfers",
            },
          }}
          onOpenDiagnostics={onOpenDiagnostics}
          onToggleInspector={onToggleInspector}
          onToggleTransfers={onToggleTransfers}
        />
      </TooltipProvider>,
    );

    const group = screen.getByRole("group", { name: "Workspace views" });
    const inspector = screen.getByRole("button", { name: "Toggle inspector" });
    const transfers = screen.getByRole("button", { name: "Toggle transfers" });
    const diagnostics = screen.getByRole("button", { name: "Open diagnostics" });
    expect(group).toContainElement(inspector);
    expect(group).toContainElement(transfers);
    expect(group).not.toContainElement(diagnostics);
    expect(inspector).toHaveAttribute("aria-pressed", "true");
    expect(transfers).toHaveAttribute("aria-pressed", "false");

    await user.click(inspector);
    await user.click(transfers);
    await user.click(diagnostics);

    expect(onToggleInspector).toHaveBeenCalledOnce();
    expect(onToggleTransfers).toHaveBeenCalledOnce();
    expect(onOpenDiagnostics).toHaveBeenCalledOnce();
  });

  it("preserves each view control's disabled state", async () => {
    const onToggleInspector = vi.fn<() => void>();
    const onToggleTransfers = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <WorkspaceToolbarViewControls
          model={{
            inspectorButton: {
              ariaLabel: "Toggle inspector",
              disabled: true,
              pressed: false,
              tooltip: "Toggle inspector",
            },
            transferButton: {
              ariaLabel: "Toggle transfers",
              disabled: false,
              pressed: false,
              tooltip: "Toggle transfers",
            },
          }}
          onOpenDiagnostics={vi.fn<() => void>()}
          onToggleInspector={onToggleInspector}
          onToggleTransfers={onToggleTransfers}
        />
      </TooltipProvider>,
    );

    const inspector = screen.getByRole("button", { name: "Toggle inspector" });
    const transfers = screen.getByRole("button", { name: "Toggle transfers" });
    expect(inspector).toBeDisabled();
    expect(transfers).toBeEnabled();

    await user.click(inspector);
    await user.click(transfers);

    expect(onToggleInspector).not.toHaveBeenCalled();
    expect(onToggleTransfers).toHaveBeenCalledOnce();
  });
});
