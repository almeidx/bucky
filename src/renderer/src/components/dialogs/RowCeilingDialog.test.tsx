/* @vitest-environment jsdom */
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
    const onNextCeilingChange = vi.fn<(nextCeiling: number) => void>();
    render(
      <Dialog open>
        <DialogContent>
          <RowCeilingDialog
            confirmRowCeiling={() => {}}
            dialog={rowCeilingDialog({ nextCeiling: 10_000 })}
            onNextCeilingChange={onNextCeilingChange}
            onStop={() => {}}
          />
        </DialogContent>
      </Dialog>,
    );

    const input = screen.getByLabelText("New row soft ceiling");
    const field = input.closest('[data-slot="field"]');

    expect(input).toHaveValue(10_000);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(field).toHaveAttribute("data-invalid", "true");
    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeDisabled();

    fireEvent.change(input, {
      target: { value: "20000" },
    });

    expect(onNextCeilingChange).toHaveBeenCalledWith(20_000);
    expect(input).toHaveAttribute("aria-invalid", "false");
    expect(field).toHaveAttribute("data-invalid", "false");
    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeEnabled();
  });

  it("submits valid ceilings and keeps the stop action separate", async () => {
    const user = userEvent.setup();
    const confirmRowCeiling = vi.fn<() => Promise<void>>(async () => undefined);
    const onStop = vi.fn<() => void>();
    render(
      <Dialog open>
        <DialogContent>
          <RowCeilingDialog
            confirmRowCeiling={confirmRowCeiling}
            dialog={rowCeilingDialog({ nextCeiling: 20_000 })}
            onNextCeilingChange={() => {}}
            onStop={onStop}
          />
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Raise row soft ceiling" }));
    await user.click(screen.getByRole("button", { name: "Keep row soft ceiling" }));

    expect(confirmRowCeiling).toHaveBeenCalledOnce();
    expect(onStop).toHaveBeenCalledOnce();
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
