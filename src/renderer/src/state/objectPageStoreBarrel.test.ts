import { describe, expect, it } from "vitest";
import * as selectors from "./objectPageSelectors.js";
import * as actions from "./objectPageStoreActions.js";
import * as barrel from "./objectPageStore.js";
import * as core from "./objectPageStoreCore.js";

describe("objectPageStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_OBJECT_PAGE_STATE).toBe(core.INITIAL_OBJECT_PAGE_STATE);
    expect(barrel.objectPageStore).toBe(core.objectPageStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.resetObjectPage).toBe(actions.resetObjectPage);
    expect(barrel.setObjectPage).toBe(actions.setObjectPage);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useObjectPageFullyLoaded).toBe(selectors.useObjectPageFullyLoaded);
    expect(barrel.useObjectPageIsTruncated).toBe(selectors.useObjectPageIsTruncated);
    expect(barrel.useObjectPageRows).toBe(selectors.useObjectPageRows);
    expect(barrel.useObjectPageState).toBe(selectors.useObjectPageState);
  });
});
