import { describe, expect, it } from "vitest";
import {
  STALE_REGION_ADOPTION_STATUS,
  regionAdoptionSaveFailureObjectPage,
  staleRegionAdoptionObjectPage,
} from "./regionAdoptionState.js";
import { objectPage } from "./regionAdoptionStateTestHelpers.js";

describe("region adoption status state", () => {
  it("builds region adoption status page updates", () => {
    const page = objectPage();

    expect(regionAdoptionSaveFailureObjectPage(page, "Config store unavailable.")).toEqual({
      ...page,
      status: "Bucket region save failed: Config store unavailable.",
    });
    expect(staleRegionAdoptionObjectPage(page)).toEqual({
      ...page,
      status: STALE_REGION_ADOPTION_STATUS,
    });
  });
});
