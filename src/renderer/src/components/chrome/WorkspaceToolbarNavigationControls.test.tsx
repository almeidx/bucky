/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "#components/ui/tooltip";
import { WorkspaceToolbarNavigationControls } from "./WorkspaceToolbarNavigationControls.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceToolbarNavigationControls", () => {
  it("keeps disabled tooltip triggers focusable, inert, and grouped as direct buttons", async () => {
    const onNavigateHistory = vi.fn<(direction: "back" | "forward") => void>();
    const onNavigateUp = vi.fn<() => void>();
    const onRefresh = vi.fn<() => void>();
    const onUpload = vi.fn<() => void>();
    const onNewFolder = vi.fn<() => void>();
    const onNewTextFile = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <WorkspaceToolbarNavigationControls
          model={{
            backButton: disabledButton("Back"),
            createButton: disabledButton("Create object"),
            forwardButton: disabledButton("Forward"),
            refreshButton: refreshButton(false),
            upButton: disabledButton("Up"),
            uploadButton: disabledButton("Upload files or folders"),
          }}
          onNavigateHistory={onNavigateHistory}
          onNavigateUp={onNavigateUp}
          onNewFolder={onNewFolder}
          onNewTextFile={onNewTextFile}
          onRefresh={onRefresh}
          onUpload={onUpload}
        />
      </TooltipProvider>,
    );

    const group = screen.getByRole("group", { name: "Browser navigation" });
    const groupedButtons = within(group).getAllByRole("button");
    expect(groupedButtons).toHaveLength(3);
    for (const button of groupedButtons) {
      expect(button.parentElement).toBe(group);
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).not.toHaveAttribute("disabled");
      expect(button).toHaveAttribute("data-slot", "button");
      expect(button).toHaveClass("aria-disabled:opacity-50");
    }

    const back = screen.getByRole("button", { name: "Back" });
    await user.hover(back);
    expect(
      await screen.findByText("Back", { selector: '[data-slot="tooltip-content"]' }),
    ).toBeVisible();
    await user.unhover(back);
    await waitFor(() =>
      expect(
        screen.queryByText("Back", { selector: '[data-slot="tooltip-content"]' }),
      ).not.toBeInTheDocument(),
    );

    back.focus();
    expect(back).toHaveFocus();
    expect(
      await screen.findByText("Back", { selector: '[data-slot="tooltip-content"]' }),
    ).toBeVisible();

    await user.click(back);
    back.focus();
    await user.keyboard("{Enter} ");
    await user.click(screen.getByRole("button", { name: "Up" }));
    await user.click(screen.getByRole("button", { name: "Upload files or folders" }));
    await user.click(screen.getByRole("button", { name: "New Folder" }));
    await user.click(screen.getByRole("button", { name: "New Text File" }));
    expect(onNavigateHistory).not.toHaveBeenCalled();
    expect(onNavigateUp).not.toHaveBeenCalled();
    expect(onUpload).not.toHaveBeenCalled();
    expect(onNewFolder).not.toHaveBeenCalled();
    expect(onNewTextFile).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("keeps the refresh name stable while suppressing repeated wide-toolbar refreshes", async () => {
    const onRefresh = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <WorkspaceToolbarNavigationControls
          model={{
            backButton: disabledButton("Back"),
            createButton: disabledButton("Create object"),
            forwardButton: disabledButton("Forward"),
            refreshButton: refreshButton(true),
            upButton: disabledButton("Up"),
            uploadButton: disabledButton("Upload files or folders"),
          }}
          onNavigateHistory={vi.fn<(direction: "back" | "forward") => void>()}
          onNavigateUp={vi.fn<() => void>()}
          onNewFolder={vi.fn<() => void>()}
          onNewTextFile={vi.fn<() => void>()}
          onRefresh={onRefresh}
          onUpload={vi.fn<() => void>()}
        />
      </TooltipProvider>,
    );

    const refresh = screen.getByRole("button", { name: "Refresh" });
    expect(refresh).toHaveAttribute("aria-disabled", "true");
    expect(refresh).not.toHaveAttribute("disabled");
    expect(refresh.querySelector("svg")).toHaveClass("motion-safe:animate-spin");

    await user.click(refresh);
    refresh.focus();
    await user.keyboard("{Enter} ");
    expect(onRefresh).not.toHaveBeenCalled();
  });
});

function disabledButton(label: string) {
  return { ariaLabel: label, disabled: true, tooltip: label };
}

function refreshButton(refreshing: boolean) {
  return { ariaLabel: "Refresh", disabled: refreshing, refreshing, tooltip: "Refresh" };
}
