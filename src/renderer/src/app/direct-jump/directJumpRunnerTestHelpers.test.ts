import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./directJumpRunnerTestHarness.js";
import { connectionId, tab, tabId } from "./directJumpRunnerTestFixtures.js";
import {
  createHarness as barrelCreateHarness,
  connectionId as barrelConnectionId,
  tab as barrelTab,
  tabId as barrelTabId,
  type DirectJump,
} from "./directJumpRunnerTestHelpers.js";
import type { DirectJump as LeafDirectJump } from "./directJumpRunnerTestTypes.js";

describe("directJumpRunnerTestHelpers", () => {
  it("keeps the helper barrel value exports stable", () => {
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelTab).toBe(tab);
    expect(barrelTabId).toBe(tabId);
  });

  it("keeps the helper barrel type exports stable", () => {
    expectTypeOf<DirectJump>().toEqualTypeOf<LeafDirectJump>();
  });
});
