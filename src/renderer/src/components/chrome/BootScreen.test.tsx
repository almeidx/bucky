/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAppUi, setStartupError } from "../../state/appUiStore.js";
import { BootScreen } from "./BootScreen.js";

describe("BootScreen", () => {
  afterEach(() => {
    cleanup();
    resetAppUi();
  });

  it("renders loading state without startup error", () => {
    const { container } = render(<BootScreen onRetry={vi.fn<() => void>()} />);

    const status = screen.getByRole("status", { name: "Restoring your workspace" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-describedby", "boot-loading-description");
    expect(status).toHaveAttribute("data-slot", "spinner");
    expect(screen.getByText("Restoring your workspace")).toBeInTheDocument();
    expect(screen.getByText("Loading connections, tabs, and layout.")).toBeInTheDocument();
    const sidebarPlaceholder = container.querySelector('[data-slot="boot-placeholder-sidebar"]');
    const workspacePlaceholder = container.querySelector(
      '[data-slot="boot-placeholder-workspace"]',
    );
    expect(sidebarPlaceholder).toBeInTheDocument();
    expect(workspacePlaceholder).toBeInTheDocument();
    expect(sidebarPlaceholder?.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    expect(workspacePlaceholder?.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders startup errors from app UI store state and retries", async () => {
    const onRetry = vi.fn<() => void>();
    const user = userEvent.setup();
    setStartupError("Snapshot IPC failed.");

    render(<BootScreen onRetry={onRetry} />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-slot", "alert");
    expect(alert).toHaveTextContent("Workspace restoration failed.");
    expect(alert).toHaveTextContent("Snapshot IPC failed.");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toHaveAttribute("data-slot", "button");

    await user.click(retry);

    expect(onRetry).toHaveBeenCalledOnce();
  });
});
