import { describe, expect, it } from "vitest";
import * as activity from "./dialogSourceActivity.js";
import * as comparisons from "./dialogSourceComparisons.js";
import * as helpers from "./dialogSourceHelpers.js";
import * as values from "./dialogValueComparisons.js";

describe("dialogSourceHelpers", () => {
  it("keeps the compatibility barrel wired to focused modules", () => {
    expect(helpers.dialogSourceFromTab).toBe(activity.dialogSourceFromTab);
    expect(helpers.isActiveBucketSelectionSource).toBe(activity.isActiveBucketSelectionSource);
    expect(helpers.isActiveConnectionDialogSource).toBe(activity.isActiveConnectionDialogSource);
    expect(helpers.isActiveConnectionDialogSourceInState).toBe(
      activity.isActiveConnectionDialogSourceInState,
    );
    expect(helpers.isActiveConnectionSelectionSource).toBe(
      activity.isActiveConnectionSelectionSource,
    );
    expect(helpers.isActiveCopyContextSource).toBe(activity.isActiveCopyContextSource);
    expect(helpers.isActiveDialogSource).toBe(activity.isActiveDialogSource);
    expect(helpers.isActiveDialogSourceInState).toBe(activity.isActiveDialogSourceInState);
    expect(helpers.isConnectionSelectionTargetInState).toBe(
      activity.isConnectionSelectionTargetInState,
    );
    expect(helpers.isTabActivationTargetInState).toBe(activity.isTabActivationTargetInState);
    expect(helpers.isSameDownloadDialog).toBe(comparisons.isSameDownloadDialog);
    expect(helpers.isSameRenameDialog).toBe(comparisons.isSameRenameDialog);
    expect(helpers.areStringArraysEqual).toBe(values.areStringArraysEqual);
    expect(helpers.areMetadataDialogValuesEqual).toBe(values.areMetadataDialogValuesEqual);
  });
});
