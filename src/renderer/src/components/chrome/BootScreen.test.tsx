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
    render(<BootScreen isRetrying={false} onRetry={vi.fn<() => void>()} />);

    expect(screen.getByRole("status", { name: "Loading Bucky" })).toHaveAttribute(
      "data-slot",
      "spinner",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains startup errors, focuses the recovery action, and retries from the keyboard", async () => {
    const onRetry = vi.fn<() => void>();
    const user = userEvent.setup();
    setStartupError("Snapshot IPC failed.");

    render(<BootScreen isRetrying={false} onRetry={onRetry} />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-slot", "alert");
    expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toBeInTheDocument();
    expect(screen.getByText(/application shell stayed closed/i)).toBeInTheDocument();
    expect(alert).toHaveTextContent("Startup details");
    expect(alert).toHaveTextContent("Snapshot IPC failed.");
    const retry = screen.getByRole("button", { name: "Retry startup" });
    expect(retry).toHaveAttribute("data-slot", "button");
    expect(retry).toHaveFocus();

    await user.keyboard("{Enter}");

    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("keeps the error visible and disables duplicate actions while retrying", () => {
    setStartupError("Snapshot IPC failed.");

    render(<BootScreen isRetrying onRetry={vi.fn<() => void>()} />);

    expect(screen.getByRole("alert")).toHaveTextContent("Snapshot IPC failed.");
    const retry = screen.getByRole("button", { name: "Retrying…" });
    expect(retry).toBeDisabled();
    expect(retry).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toHaveFocus();
    expect(retry.querySelector('[data-slot="spinner"]')).toHaveAttribute(
      "data-icon",
      "inline-start",
    );
  });
});
