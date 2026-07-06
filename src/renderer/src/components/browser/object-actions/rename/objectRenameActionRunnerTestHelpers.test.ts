import { describe, expect, expectTypeOf, it } from "vitest";
import { createHarness } from "./objectRenameActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectRow,
  renameDialog,
  source,
  tabId,
} from "./objectRenameActionRunnerTestFixtures.js";
import {
  activeTab as barrelActiveTab,
  connectionId as barrelConnectionId,
  createHarness as barrelCreateHarness,
  objectRow as barrelObjectRow,
  renameDialog as barrelRenameDialog,
  source as barrelSource,
  tabId as barrelTabId,
  type StartRename,
} from "./objectRenameActionRunnerTestHelpers.js";
import * as helperBarrel from "./objectRenameActionRunnerTestHelpers.js";
import type { StartRename as LeafStartRename } from "./objectRenameActionRunnerTestTypes.js";

describe("objectRenameActionRunnerTestHelpers", () => {
  it("keeps the helper barrel exports stable", () => {
    expect(Object.keys(helperBarrel).sort()).toEqual([
      "activeTab",
      "connectionId",
      "createHarness",
      "objectRow",
      "renameDialog",
      "source",
      "tabId",
    ]);
    expect(barrelActiveTab).toBe(activeTab);
    expect(barrelConnectionId).toBe(connectionId);
    expect(barrelCreateHarness).toBe(createHarness);
    expect(barrelObjectRow).toBe(objectRow);
    expect(barrelRenameDialog).toBe(renameDialog);
    expect(barrelSource).toBe(source);
    expect(barrelTabId).toBe(tabId);
    expectTypeOf<StartRename>().toEqualTypeOf<LeafStartRename>();
  });
});
