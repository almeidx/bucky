/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { setStartupError } from "../../state/appUiStore.js";
import { BootScreen } from "./BootScreen.js";

describe("BootScreen", () => {
	it("announces the loading shell without an error", () => {
		render(<BootScreen isRetrying={false} onRetry={vi.fn<() => void>()} />);

		const status = screen.getByRole("status", { name: "Restoring your workspace" });
		expect(status).toHaveAttribute("aria-busy", "true");
		expect(status).toHaveAttribute("aria-live", "polite");
		expect(status).toHaveAttribute("aria-describedby", "boot-loading-description");
		expect(screen.getByText("Restoring your workspace")).toBeInTheDocument();
		expect(screen.getByText("Loading connections, tabs, and layout.")).toHaveClass("sr-only");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("explains startup errors, focuses the recovery action, and retries from the keyboard", async () => {
		const onRetry = vi.fn<() => void>();
		const user = userEvent.setup();
		setStartupError("Snapshot IPC failed.");

		render(<BootScreen isRetrying={false} onRetry={onRetry} />);

		const alert = screen.getByRole("alert");
		expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toBeInTheDocument();
		expect(screen.getByText("Your saved workspace could not be loaded.")).toBeInTheDocument();
		expect(alert).toHaveTextContent("Startup details");
		expect(alert).toHaveTextContent("Snapshot IPC failed.");
		const retry = screen.getByRole("button", { name: "Retry startup" });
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
	});
});
