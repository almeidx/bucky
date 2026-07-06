import { describe, expectTypeOf, it } from "vitest";
import type {
  ManualBucketActionRunnerOptions,
  ManualBucketActions,
  ManualBucketApi,
} from "./manualBucketActionRunner.js";
import type {
  ManualBucketActionRunnerOptions as ManualBucketActionRunnerOptionsSource,
  ManualBucketActions as ManualBucketActionsSource,
  ManualBucketApi as ManualBucketApiSource,
} from "./manualBucketActionTypes.js";

describe("manualBucketActionRunner contracts", () => {
  it("re-exports manual bucket runner action contracts", () => {
    expectTypeOf<ManualBucketActionRunnerOptions>().toEqualTypeOf<ManualBucketActionRunnerOptionsSource>();
    expectTypeOf<ManualBucketActions>().toEqualTypeOf<ManualBucketActionsSource>();
    expectTypeOf<ManualBucketApi>().toEqualTypeOf<ManualBucketApiSource>();
  });
});
