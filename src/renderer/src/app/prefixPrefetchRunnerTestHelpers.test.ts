import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./prefixPrefetchRunnerHarness.js";
import {
  connectionId,
  existingRow,
  listResult,
  nextRow,
  objectPage,
} from "./prefixPrefetchRunnerTestFixtures.js";
import {
  connectionId as barrelConnectionId,
  createHarness as barrelCreateHarness,
  existingRow as barrelExistingRow,
  listResult as barrelListResult,
  nextRow as barrelNextRow,
  objectPage as barrelObjectPage,
  type ListPrefix,
} from "./prefixPrefetchRunnerTestHelpers.js";
import * as helperBarrel from "./prefixPrefetchRunnerTestHelpers.js";
import type { ListPrefix as LeafListPrefix } from "./prefixPrefetchRunnerTestTypes.js";

describe("prefixPrefetchRunnerTestHelpers", () => {
  it("keeps the helper barrel exports stable", () => {
    expect(Object.keys(helperBarrel).sort()).toEqual([
      "connectionId",
      "createHarness",
      "existingRow",
      "listResult",
      "nextRow",
      "objectPage",
    ]);
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelExistingRow).toBe(existingRow);
    expect(barrelListResult).toBe(listResult);
    expect(barrelNextRow).toBe(nextRow);
    expect(barrelObjectPage).toBe(objectPage);
    expectTypeOf<ListPrefix>().toEqualTypeOf<LeafListPrefix>();
  });
});
