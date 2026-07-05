import { describe, expect, it } from "vitest";
import {
  buildCoreBrowserActionsOptions,
  buildCoreChromeActionsOptions,
  buildCoreStartupSnapshotActionsOptions,
} from "./appControllerCoreActionInputs.js";
import { buildCoreBrowserActionsOptions as buildCoreBrowserActionsOptionsSource } from "./appControllerCoreBrowserActionInputs.js";
import { buildCoreChromeActionsOptions as buildCoreChromeActionsOptionsSource } from "./appControllerCoreChromeActionInputs.js";
import { buildCoreStartupSnapshotActionsOptions as buildCoreStartupSnapshotActionsOptionsSource } from "./appControllerCoreStartupActionInputs.js";

describe("app controller core action input barrel", () => {
  it("re-exports core input builders", () => {
    expect(buildCoreBrowserActionsOptions).toBe(buildCoreBrowserActionsOptionsSource);
    expect(buildCoreChromeActionsOptions).toBe(buildCoreChromeActionsOptionsSource);
    expect(buildCoreStartupSnapshotActionsOptions).toBe(
      buildCoreStartupSnapshotActionsOptionsSource,
    );
  });
});
