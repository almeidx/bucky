import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./objectDetailDialogActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectDetails,
  objectSource,
  previewResult,
  tabId,
} from "./objectDetailDialogActionRunnerTestFixtures.js";
import {
  activeTab as barrelActiveTab,
  connectionId as barrelConnectionId,
  createHarness as barrelCreateHarness,
  objectDetails as barrelObjectDetails,
  objectSource as barrelObjectSource,
  previewResult as barrelPreviewResult,
  tabId as barrelTabId,
  type LoadObjectDetails,
} from "./objectDetailDialogActionRunnerTestHelpers.js";
import * as helperBarrel from "./objectDetailDialogActionRunnerTestHelpers.js";
import type { LoadObjectDetails as LeafLoadObjectDetails } from "./objectDetailDialogActionRunnerTestTypes.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";

describe("objectDetailDialogActionRunnerTestHelpers", () => {
  it("keeps the helper barrel value exports stable", () => {
    expect(Object.keys(helperBarrel).sort()).toEqual([
      "activeTab",
      "connectionId",
      "createHarness",
      "objectDetails",
      "objectSource",
      "previewResult",
      "tabId",
    ]);
    expect(barrelActiveTab).toBe(activeTab);
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelObjectDetails).toBe(objectDetails);
    expect(barrelObjectSource).toBe(objectSource);
    expect(barrelPreviewResult).toBe(previewResult);
    expect(barrelTabId).toBe(tabId);
  });

  it("keeps the helper barrel type exports stable", () => {
    expectTypeOf<LoadObjectDetails>().toEqualTypeOf<LeafLoadObjectDetails>();
    expectTypeOf<LoadObjectDetails>().toEqualTypeOf<LoadObjectDetailsForLocation>();
  });
});
