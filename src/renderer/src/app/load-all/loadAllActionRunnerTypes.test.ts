import { describe, expectTypeOf, it } from "vitest";
import type {
  LoadAllActionApi as LoadAllActionApiSource,
  LoadAllActionRunnerOptions as LoadAllActionRunnerOptionsSource,
} from "./loadAllActionTypes.js";
import type { LoadAllActionApi, LoadAllActionRunnerOptions } from "./loadAllActionRunner.js";
import { createLoadAllActions } from "./loadAllActionRunner.js";
import type { LoadAllActions } from "./loadAllTypes.js";

describe("loadAllActionRunner contracts", () => {
  it("preserves the public load-all action runner contracts", () => {
    expectTypeOf<LoadAllActionApi>().toEqualTypeOf<LoadAllActionApiSource>();
    expectTypeOf<LoadAllActionRunnerOptions>().toEqualTypeOf<LoadAllActionRunnerOptionsSource>();
    expectTypeOf<
      Parameters<typeof createLoadAllActions>[0]
    >().toEqualTypeOf<LoadAllActionRunnerOptionsSource>();
    expectTypeOf<ReturnType<typeof createLoadAllActions>>().toEqualTypeOf<LoadAllActions>();
  });
});
