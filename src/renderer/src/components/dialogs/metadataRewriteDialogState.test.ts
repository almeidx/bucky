import { describe, expect, it } from "vitest";
import * as rewriteState from "./metadataRewriteDialogState.js";
import * as validationState from "./metadataRewriteValidationState.js";
import * as valuesState from "./metadataRewriteValues.js";

describe("metadataRewriteDialogState", () => {
  it("keeps the compatibility metadata rewrite barrel wired to split modules", () => {
    expect(rewriteState.metadataDialogValuesEqual).toBe(valuesState.metadataDialogValuesEqual);
    expect(rewriteState.metadataValuesFromDetails).toBe(valuesState.metadataValuesFromDetails);
    expect(rewriteState.metadataValuesFromDialog).toBe(valuesState.metadataValuesFromDialog);
    expect(rewriteState.metadataDialogHasChanges).toBe(validationState.metadataDialogHasChanges);
    expect(rewriteState.metadataDialogHasDuplicateUserMetadata).toBe(
      validationState.metadataDialogHasDuplicateUserMetadata,
    );
    expect(rewriteState.metadataDialogHasInvalidUserMetadata).toBe(
      validationState.metadataDialogHasInvalidUserMetadata,
    );
    expect(rewriteState.metadataDialogWarnings).toBe(validationState.metadataDialogWarnings);
  });
});
