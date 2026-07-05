import { describe, expect, it } from "vitest";
import * as helpers from "./renameDialogHelpers.js";
import * as previewState from "./renameDialogPreviewState.js";
import * as submitState from "./renameDialogSubmitState.js";
import * as singleObjectState from "./singleObjectRenameState.js";

describe("renameDialogHelpers", () => {
  it("keeps the compatibility helper barrel wired to the split state modules", () => {
    expect(helpers.isRenameDisabled).toBe(submitState.isRenameDisabled);
    expect(helpers.renamedObjectRow).toBe(previewState.renamedObjectRow);
    expect(helpers.renameOverwriteExamples).toBe(previewState.renameOverwriteExamples);
    expect(helpers.singleObjectRenameDefaultName).toBe(
      singleObjectState.singleObjectRenameDefaultName,
    );
    expect(helpers.singleObjectRenameDestinationKey).toBe(
      singleObjectState.singleObjectRenameDestinationKey,
    );
    expect(helpers.singleObjectRenamePlan).toBe(singleObjectState.singleObjectRenamePlan);
    expect(helpers.singleObjectRenameRow).toBe(singleObjectState.singleObjectRenameRow);
  });
});
