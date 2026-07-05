/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { RowCeilingDialog } from "./RowCeilingDialog.js";

describe("RowCeilingDialog", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the split field and keeps invalid ceilings blocked", () => {
    const onNextCeilingChange = vi.fn<(nextCeiling: number) => void>();
    render(
      <RowCeilingDialog
        confirmRowCeiling={() => {}}
        dialog={rowCeilingDialog({ nextCeiling: 10_000 })}
        onNextCeilingChange={onNextCeilingChange}
        onStop={() => {}}
      />,
    );

    expect(screen.getByLabelText("New row soft ceiling")).toHaveValue(10_000);
    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeDisabled();

    fireEvent.change(screen.getByLabelText("New row soft ceiling"), {
      target: { value: "20000" },
    });

    expect(onNextCeilingChange).toHaveBeenCalledWith(20_000);
    expect(screen.getByRole("button", { name: "Raise row soft ceiling" })).toBeEnabled();
  });

  it("submits valid ceilings and keeps the stop action separate", async () => {
    const user = userEvent.setup();
    const confirmRowCeiling = vi.fn<() => Promise<void>>(async () => undefined);
    const onStop = vi.fn<() => void>();
    render(
      <RowCeilingDialog
        confirmRowCeiling={confirmRowCeiling}
        dialog={rowCeilingDialog({ nextCeiling: 20_000 })}
        onNextCeilingChange={() => {}}
        onStop={onStop}
      />,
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
