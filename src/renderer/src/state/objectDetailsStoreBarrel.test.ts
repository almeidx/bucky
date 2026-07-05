import { describe, expect, it } from "vitest";
import * as actions from "./objectDetailsStoreActions.js";
import * as selectors from "./objectDetailsSelectors.js";
import * as core from "./objectDetailsStoreCore.js";
import * as barrel from "./objectDetailsStore.js";

describe("objectDetailsStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_OBJECT_DETAILS_STATE).toBe(core.INITIAL_OBJECT_DETAILS_STATE);
    expect(barrel.objectDetailsStore).toBe(core.objectDetailsStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.resetObjectDetails).toBe(actions.resetObjectDetails);
    expect(barrel.setInspector).toBe(actions.setInspector);
    expect(barrel.setPreview).toBe(actions.setPreview);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useInspectorDetails).toBe(selectors.useInspectorDetails);
    expect(barrel.useObjectDetailsState).toBe(selectors.useObjectDetailsState);
    expect(barrel.useObjectPreview).toBe(selectors.useObjectPreview);
    expect(barrel.useObjectPreviewOpen).toBe(selectors.useObjectPreviewOpen);
  });
});
