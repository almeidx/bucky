import { describe, expectTypeOf, it } from "vitest";
import type { BrowserCleanupActions } from "../../components/browser/cleanup/useBrowserCleanupActions.js";
import type { BrowserRequestControllerStateSnapshot } from "./browserRequestControllerState.js";
import type { BrowserRequestControllerOptions as BrowserRequestControllerOptionsSource } from "./browserRequestControllerTypes.js";
import type {
  BrowserRequestController,
  BrowserRequestControllerOptions,
} from "./useBrowserRequestController.js";
import { useBrowserRequestController } from "./useBrowserRequestController.js";

describe("useBrowserRequestController contracts", () => {
  it("preserves the public controller contract exports", () => {
    expectTypeOf<BrowserRequestController>().toEqualTypeOf<
      ReturnType<typeof useBrowserRequestController>
    >();
    expectTypeOf<BrowserRequestControllerOptions>().toEqualTypeOf<BrowserRequestControllerOptionsSource>();
    expectTypeOf<
      Parameters<typeof useBrowserRequestController>[0]
    >().toEqualTypeOf<BrowserRequestControllerOptionsSource>();
    expectTypeOf<BrowserRequestController["cleanup"]>().toEqualTypeOf<BrowserCleanupActions>();
    expectTypeOf<
      BrowserRequestController["state"]
    >().toEqualTypeOf<BrowserRequestControllerStateSnapshot>();
  });
});
