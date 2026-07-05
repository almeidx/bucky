import { describe, expect, it } from "vitest";
import * as helpers from "./metadataDialogHelpers.js";
import * as keyValueState from "./keyValueDialogState.js";
import * as validationState from "./metadataRewriteValidationState.js";
import * as valuesState from "./metadataRewriteValues.js";
import * as tagState from "./tagDialogState.js";

describe("metadataDialogHelpers", () => {
  it("keeps the metadata helper barrel wired to focused helper modules", () => {
    expect(helpers.formatKeyValueLines).toBe(keyValueState.formatKeyValueLines);
    expect(helpers.parseKeyValueLines).toBe(keyValueState.parseKeyValueLines);
    expect(helpers.metadataDialogHasChanges).toBe(validationState.metadataDialogHasChanges);
    expect(helpers.metadataDialogHasDuplicateUserMetadata).toBe(
      validationState.metadataDialogHasDuplicateUserMetadata,
    );
    expect(helpers.metadataDialogHasInvalidUserMetadata).toBe(
      validationState.metadataDialogHasInvalidUserMetadata,
    );
    expect(helpers.metadataDialogWarnings).toBe(validationState.metadataDialogWarnings);
    expect(helpers.metadataValuesFromDetails).toBe(valuesState.metadataValuesFromDetails);
    expect(helpers.metadataValuesFromDialog).toBe(valuesState.metadataValuesFromDialog);
    expect(helpers.tagDialogWarnings).toBe(tagState.tagDialogWarnings);
  });
});
