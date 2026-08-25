/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { Dialog, DialogContent } from "../ui/dialog.js";
import { RowCeilingDialog } from "./RowCeilingDialog.js";

describe("RowCeilingDialog", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the split field and keeps invalid ceilings blocked", () => {
    const confirmRowCeiling = vi.fn<() => Promise<void>>(async () => undefined);
    const onNextCeilingChange = vi.fn<(nextCeiling: number) => void>();
    render(
      <Dialog open>
        <DialogContent>
          <RowCeilingDialog
            confirmRowCeiling={confirmRowCeiling}
            dialog={rowCeilingDialog({ nextCeiling: 10_000 })}
            onNextCeilingChange={onNextCeilingChange}
          />
        </DialogContent>
      </Dialog>,
    );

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
    expect(confirmRowCeiling).not.toHaveBeenCalled();

    fireEvent.change(input, {
      target: { value: "20000" },
    });

    expect(onNextCeilingChange).toHaveBeenCalledWith(20_000);
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(input).not.toHaveAttribute("aria-describedby");
    expect(field).toHaveAttribute("data-invalid", "false");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Increase limit" })).toBeEnabled();
  });

  it("uses the loaded row count as the effective minimum when it exceeds the ceiling", () => {
    render(
      <Dialog open>
        <DialogContent>
          <RowCeilingDialog
            confirmRowCeiling={() => {}}
            dialog={rowCeilingDialog({
              ceiling: 250_000,
              loadedCount: 1_234_567_890,
              nextCeiling: 1_234_567_889,
            })}
            onNextCeilingChange={() => {}}
          />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByLabelText("Maximum rows to load")).toHaveAttribute("min", "1234567890");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a number of at least 1,234,567,890.",
    );
  });

  it("submits valid ceilings and uses the stock close action for the current limit", async () => {
    const user = userEvent.setup();
    const confirmRowCeiling = vi.fn<() => Promise<void>>(async () => undefined);
    render(
      <Dialog open>
        <DialogContent>
          <RowCeilingDialog
            confirmRowCeiling={confirmRowCeiling}
            dialog={rowCeilingDialog({ nextCeiling: 20_000 })}
            onNextCeilingChange={() => {}}
          />
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Increase limit" }));
    await user.click(screen.getByRole("button", { name: "Keep current limit" }));

    expect(screen.getByRole("button", { name: "Increase limit" })).toHaveClass("bg-primary");
    expect(confirmRowCeiling).toHaveBeenCalledOnce();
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
