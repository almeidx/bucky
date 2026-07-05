import { describe, expect, it } from "vitest";
import {
  buildCoreBrowserNavigationOptions,
  buildCoreDirectJumpOptions,
  buildCoreObjectDetailsOptions,
  buildCorePrefixPageListOptions,
  buildCoreRegionAdoptionOptions,
  buildCoreTabLifecycleOptions,
  buildCoreViewStateOptions,
} from "./appBrowserCoreActionInputs.js";
import { buildCoreBrowserNavigationOptions as buildCoreBrowserNavigationOptionsSource } from "./appBrowserCoreNavigationActionInputs.js";
import { buildCoreDirectJumpOptions as buildCoreDirectJumpOptionsSource } from "./appBrowserCoreNavigationActionInputs.js";
import { buildCoreObjectDetailsOptions as buildCoreObjectDetailsOptionsSource } from "./appBrowserCoreNavigationActionInputs.js";
import { buildCorePrefixPageListOptions as buildCorePrefixPageListOptionsSource } from "./appBrowserCoreListingActionInputs.js";
import { buildCoreRegionAdoptionOptions as buildCoreRegionAdoptionOptionsSource } from "./appBrowserCoreNavigationActionInputs.js";
import { buildCoreTabLifecycleOptions as buildCoreTabLifecycleOptionsSource } from "./appBrowserCoreListingActionInputs.js";
import { buildCoreViewStateOptions as buildCoreViewStateOptionsSource } from "./appBrowserCoreNavigationActionInputs.js";

describe("app browser core action input barrel", () => {
  it("re-exports listing and navigation input builders", () => {
    expect(buildCoreBrowserNavigationOptions).toBe(buildCoreBrowserNavigationOptionsSource);
    expect(buildCoreDirectJumpOptions).toBe(buildCoreDirectJumpOptionsSource);
    expect(buildCoreObjectDetailsOptions).toBe(buildCoreObjectDetailsOptionsSource);
    expect(buildCorePrefixPageListOptions).toBe(buildCorePrefixPageListOptionsSource);
    expect(buildCoreRegionAdoptionOptions).toBe(buildCoreRegionAdoptionOptionsSource);
    expect(buildCoreTabLifecycleOptions).toBe(buildCoreTabLifecycleOptionsSource);
    expect(buildCoreViewStateOptions).toBe(buildCoreViewStateOptionsSource);
  });
});
