import { describe, expect, it } from "vitest";
import * as actions from "./objectListFocusStoreActions.js";
import * as core from "./objectListFocusStoreCore.js";
import * as selectors from "./objectListFocusSelectors.js";
import * as barrel from "./objectListFocusStore.js";

describe("objectListFocusStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_OBJECT_LIST_FOCUS_STATE).toBe(core.INITIAL_OBJECT_LIST_FOCUS_STATE);
    expect(barrel.objectListFocusStore).toBe(core.objectListFocusStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.resetObjectListFocus).toBe(actions.resetObjectListFocus);
    expect(barrel.setFocusedRowId).toBe(actions.setFocusedRowId);
    expect(barrel.setSelectedIndexAnchor).toBe(actions.setSelectedIndexAnchor);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useFocusedRowId).toBe(selectors.useFocusedRowId);
    expect(barrel.useObjectListFocusState).toBe(selectors.useObjectListFocusState);
    expect(barrel.useSelectedIndexAnchor).toBe(selectors.useSelectedIndexAnchor);
  });
});
