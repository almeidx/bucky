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
    render(<BootScreen onRetry={vi.fn<() => void>()} />);

    expect(screen.getByRole("status", { name: "Loading Bucky" })).toHaveAttribute(
      "data-slot",
      "spinner",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders startup errors from app UI store state and retries", async () => {
    const onRetry = vi.fn<() => void>();
    const user = userEvent.setup();
    setStartupError("Snapshot IPC failed.");

    render(<BootScreen onRetry={onRetry} />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-slot", "alert");
    expect(alert).toHaveTextContent("Startup failed.");
    expect(alert).toHaveTextContent("Snapshot IPC failed.");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toHaveAttribute("data-slot", "button");

    await user.click(retry);

    expect(onRetry).toHaveBeenCalledOnce();
  });
});
