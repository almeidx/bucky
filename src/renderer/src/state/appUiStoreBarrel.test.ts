import { describe, expect, it } from "vitest";
import * as actions from "./appUiStoreActions.js";
import * as selectors from "./appUiSelectors.js";
import * as core from "./appUiStoreCore.js";
import * as barrel from "./appUiStore.js";

describe("appUiStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_APP_UI_STATE).toBe(core.INITIAL_APP_UI_STATE);
    expect(barrel.appUiStore).toBe(core.appUiStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.resetAppUi).toBe(actions.resetAppUi);
    expect(barrel.setDraggingUpload).toBe(actions.setDraggingUpload);
    expect(barrel.setOpeningBucket).toBe(actions.setOpeningBucket);
    expect(barrel.setStartupError).toBe(actions.setStartupError);
    expect(barrel.setSwitchingConnectionId).toBe(actions.setSwitchingConnectionId);
    expect(barrel.setTestingConnectionId).toBe(actions.setTestingConnectionId);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useAppUiState).toBe(selectors.useAppUiState);
    expect(barrel.useDraggingUpload).toBe(selectors.useDraggingUpload);
    expect(barrel.useOpeningBucket).toBe(selectors.useOpeningBucket);
    expect(barrel.useStartupError).toBe(selectors.useStartupError);
    expect(barrel.useSwitchingConnectionId).toBe(selectors.useSwitchingConnectionId);
    expect(barrel.useTestingConnectionId).toBe(selectors.useTestingConnectionId);
  });
});
