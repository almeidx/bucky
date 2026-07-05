/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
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

    expect(screen.getByLabelText("Loading Bucky")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders startup errors from app UI store state", () => {
    setStartupError("Snapshot IPC failed.");

    render(<BootScreen onRetry={vi.fn<() => void>()} />);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Startup failed.");
    expect(alert).toHaveTextContent("Snapshot IPC failed.");
  });
});
