import { describe, expect, it } from "vitest";
import { manualBucketDialog } from "../../app/buckets/manualBucketActionRunnerTestFixtures.js";
import { manualBucketDialogFormValues } from "./useManualBucketDialogForm.js";

describe("useManualBucketDialogForm helpers", () => {
  it("projects manual bucket dialog state into form defaults", () => {
    const dialog = manualBucketDialog("logs/archive");

    expect(manualBucketDialogFormValues(dialog)).toEqual({ bucket: "logs/archive" });
  });
});
