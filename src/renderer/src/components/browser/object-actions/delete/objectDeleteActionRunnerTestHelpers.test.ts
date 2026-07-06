import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./objectDeleteActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectRow,
  prefixRow,
  source,
  tabId,
} from "./objectDeleteActionRunnerTestFixtures.js";
import {
  activeTab as barrelActiveTab,
  connectionId as barrelConnectionId,
  createHarness as barrelCreateHarness,
  objectRow as barrelObjectRow,
  prefixRow as barrelPrefixRow,
  source as barrelSource,
  tabId as barrelTabId,
  type BucketVersioning,
  type StartDelete,
} from "./objectDeleteActionRunnerTestHelpers.js";
import * as helperBarrel from "./objectDeleteActionRunnerTestHelpers.js";
import type {
  BucketVersioning as LeafBucketVersioning,
  StartDelete as LeafStartDelete,
} from "./objectDeleteActionRunnerTestTypes.js";

describe("objectDeleteActionRunnerTestHelpers", () => {
  it("keeps the helper barrel exports stable", () => {
    expect(Object.keys(helperBarrel).sort()).toEqual([
      "activeTab",
      "connectionId",
      "createHarness",
      "objectRow",
      "prefixRow",
      "source",
      "tabId",
    ]);
    expect(barrelActiveTab).toBe(activeTab);
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelObjectRow).toBe(objectRow);
    expect(barrelPrefixRow).toBe(prefixRow);
    expect(barrelSource).toBe(source);
    expect(barrelTabId).toBe(tabId);
    expectTypeOf<BucketVersioning>().toEqualTypeOf<LeafBucketVersioning>();
    expectTypeOf<StartDelete>().toEqualTypeOf<LeafStartDelete>();
  });
});
