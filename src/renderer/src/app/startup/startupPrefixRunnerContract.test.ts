import { describe, expectTypeOf, it } from "vitest";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunner.js";
import type { StartupPrefixRunnerDependencies as StartupPrefixRunnerDependenciesSource } from "./startupPrefixRunnerTypes.js";

describe("startupPrefixRunner contract", () => {
  it("re-exports runner dependency types from the public runner module", () => {
    expectTypeOf<StartupPrefixRunnerDependencies>().toEqualTypeOf<StartupPrefixRunnerDependenciesSource>();
  });
});
