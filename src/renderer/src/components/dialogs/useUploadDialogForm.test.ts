import { describe, expect, it } from "vitest";
import { uploadDialogFormValues } from "./useUploadDialogForm.js";

describe("useUploadDialogForm helpers", () => {
  it("projects the upload conflict policy into form defaults", () => {
    expect(uploadDialogFormValues("skip")).toEqual({ conflictPolicy: "skip" });
  });
});
