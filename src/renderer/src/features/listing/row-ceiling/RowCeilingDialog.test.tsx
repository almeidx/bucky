/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { RowCeilingDialogState } from "../../../state/dialogState.js";
import { getDialogState, setDialog } from "../../../state/dialogStore.js";
import { renderDialog } from "../../dialogs/dialogTestHarness.js";

describe("RowCeilingDialog", () => {
	it("renders the split field and keeps invalid ceilings blocked", () => {
		const api = renderDialog(rowCeilingDialog({ nextCeiling: 10_000 }));

		const input = screen.getByLabelText("Maximum rows to load");
		const field = input.closest('[data-slot="field"]');

		expect(input).toHaveValue(10_000);
		expect(input).toHaveAttribute("min", "10001");
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAttribute("aria-describedby", "row-soft-ceiling-error");
		expect(field).toHaveAttribute("data-invalid", "true");
		expect(screen.getByRole("alert")).toHaveTextContent("Enter a number greater than 10,000.");
		expect(screen.getByRole("button", { name: "Increase limit" })).toBeDisabled();

		const form = input.closest("form");
		expect(form).toBeInstanceOf(HTMLFormElement);
		fireEvent.submit(form as HTMLFormElement);
		expect(input).toHaveFocus();
		expect(api.setRowSoftCeiling).not.toHaveBeenCalled();

		fireEvent.change(input, {
			target: { value: "20000" },
		});

		expect(getDialogState()).toEqual(rowCeilingDialog({ nextCeiling: 20_000 }));
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).not.toHaveAttribute("aria-describedby");
		expect(field).toHaveAttribute("data-invalid", "false");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Increase limit" })).toBeEnabled();
	});

	it("uses the loaded row count as the effective minimum when it exceeds the ceiling", () => {
		renderDialog(
			rowCeilingDialog({
				ceiling: 250_000,
				loadedCount: 1_234_567_890,
				nextCeiling: 1_234_567_889,
			}),
		);

		expect(screen.getByLabelText("Maximum rows to load")).toHaveAttribute("min", "1234567890");
		expect(screen.getByRole("alert")).toHaveTextContent("Enter a number of at least 1,234,567,890.");
	});

	it("submits valid ceilings and uses the stock close action for the current limit", async () => {
		const user = userEvent.setup();
		const dialog = rowCeilingDialog({ nextCeiling: 20_000 });
		const api = renderDialog(dialog);

		expect(screen.getByRole("button", { name: "Increase limit" })).toHaveClass("bg-primary");
		await user.click(screen.getByRole("button", { name: "Keep current limit" }));

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(api.setRowSoftCeiling).not.toHaveBeenCalled();

		act(() => setDialog(dialog));
		await user.click(screen.getByRole("button", { name: "Increase limit" }));

		expect(api.setRowSoftCeiling).toHaveBeenCalledExactlyOnceWith(20_000);
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
	});
});

function rowCeilingDialog(overrides: Partial<RowCeilingDialogState> = {}): RowCeilingDialogState {
	return {
		ceiling: 10_000,
		kind: "row-ceiling",
		loadedCount: 10_000,
		nextCeiling: 20_000,
		...overrides,
	};
}
