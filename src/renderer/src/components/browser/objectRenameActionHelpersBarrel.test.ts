import { describe, expect, it } from "vitest";
import * as helpers from "./objectRenameActionHelpers.js";
import * as lifecycleState from "./objectRenameDialogLifecycleState.js";
import * as planState from "./objectRenamePlanState.js";

describe("objectRenameActionHelpers barrel", () => {
  it("keeps the legacy object rename helper surface stable", () => {
    expect(helpers.objectRenamePlanForDialog).toBe(planState.objectRenamePlanForDialog);
    expect(helpers.closeMatchingRenameDialog).toBe(lifecycleState.closeMatchingRenameDialog);
    expect(helpers.closeStaleRenameDialog).toBe(lifecycleState.closeStaleRenameDialog);
    expect(helpers.renameSelectionChangedStatus).toBe(lifecycleState.renameSelectionChangedStatus);
    expect(helpers.renameStartFailedStatus).toBe(lifecycleState.renameStartFailedStatus);
  });
});
