import { describe, expect, expectTypeOf, it } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { createHarness } from "./objectDetailsLoadActionsHarness.js";
import {
  activeTab,
  activeTabForSource,
  bucket,
  connectionId,
  key,
  normalizedError,
  objectDetails,
  objectPage,
  source,
  tabId,
} from "./objectDetailsLoadActionsTestFixtures.js";
import {
  activeTab as barrelActiveTab,
  activeTabForSource as barrelActiveTabForSource,
  bucket as barrelBucket,
  connectionId as barrelConnectionId,
  createHarness as barrelCreateHarness,
  key as barrelKey,
  normalizedError as barrelNormalizedError,
  objectDetails as barrelObjectDetails,
  objectPage as barrelObjectPage,
  source as barrelSource,
  tabId as barrelTabId,
  type HeadObject,
} from "./objectDetailsLoadActionsTestHelpers.js";
import * as helperBarrel from "./objectDetailsLoadActionsTestHelpers.js";
import type { HeadObject as LeafHeadObject } from "./objectDetailsLoadActionsTestTypes.js";

describe("objectDetailsLoadActionsTestHelpers", () => {
  it("keeps the helper barrel value exports stable", () => {
    expect(Object.keys(helperBarrel).sort()).toEqual([
      "activeTab",
      "activeTabForSource",
      "bucket",
      "connectionId",
      "createHarness",
      "key",
      "normalizedError",
      "objectDetails",
      "objectPage",
      "source",
      "tabId",
    ]);
    expect(barrelActiveTab).toBe(activeTab);
    expect(barrelActiveTabForSource).toBe(activeTabForSource);
    expect(barrelBucket).toBe(bucket);
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelKey).toBe(key);
    expect(barrelNormalizedError).toBe(normalizedError);
    expect(barrelObjectDetails).toBe(objectDetails);
    expect(barrelObjectPage).toBe(objectPage);
    expect(barrelSource).toBe(source);
    expect(barrelTabId).toBe(tabId);
  });

  it("keeps the helper barrel type exports stable", () => {
    expectTypeOf<HeadObject>().toEqualTypeOf<LeafHeadObject>();
    expectTypeOf<HeadObject>().toEqualTypeOf<BuckyApi["headObject"]>();
  });
});
