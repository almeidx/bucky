import { afterEach, describe, expect, it } from "vitest";
import { INITIAL_DIALOG_STATE } from "./dialogState.js";
import { dialogStore, resetDialog, setDialog } from "./dialogStore.js";

describe("dialogStore", () => {
  afterEach(() => {
    resetDialog();
  });

  it("updates and resets dialog state", () => {
    setDialog({
      ceiling: 1_000,
      kind: "row-ceiling",
      loadedCount: 1_000,
      nextCeiling: 2_000,
    });

    expect(dialogStore.state).toEqual({
      ceiling: 1_000,
      kind: "row-ceiling",
      loadedCount: 1_000,
      nextCeiling: 2_000,
    });

    setDialog((current) =>
      current.kind === "row-ceiling" ? { ...current, nextCeiling: 3_000 } : current,
    );

    expect(dialogStore.state).toMatchObject({
      kind: "row-ceiling",
      nextCeiling: 3_000,
    });

    resetDialog();

    expect(dialogStore.state).toEqual(INITIAL_DIALOG_STATE);
  });

  it("preserves the current state object for no-op functional updates", () => {
    setDialog({
      ceiling: 1_000,
      kind: "row-ceiling",
      loadedCount: 1_000,
      nextCeiling: 2_000,
    });
    const previous = dialogStore.state;

    setDialog((current) => current);

    expect(dialogStore.state).toBe(previous);
  });
});
