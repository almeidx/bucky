import { describe, expect, it } from "vitest";
import * as selectors from "./dialogSelectors.js";
import * as actions from "./dialogStoreActions.js";
import * as barrel from "./dialogStore.js";
import * as core from "./dialogStoreCore.js";

describe("dialogStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.dialogStore).toBe(core.dialogStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.resetDialog).toBe(actions.resetDialog);
    expect(barrel.setDialog).toBe(actions.setDialog);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useDialogState).toBe(selectors.useDialogState);
  });
});
