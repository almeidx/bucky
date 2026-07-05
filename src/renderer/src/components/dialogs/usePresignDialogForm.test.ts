import { describe, expect, it } from "vitest";
import {
  presignDialogFormValues,
  presignExpiryDialogValue,
  presignExpiryFieldValue,
} from "./usePresignDialogForm.js";

describe("usePresignDialogForm helpers", () => {
  it("uses blank field state for non-finite stored expiry values", () => {
    expect(presignDialogFormValues({ expires: Number.NaN, filename: "report.json" })).toEqual({
      expires: "",
      filename: "report.json",
    });
  });

  it("coerces expiry field values between input and dialog state", () => {
    expect(presignExpiryFieldValue("")).toBe("");
    expect(presignExpiryDialogValue("")).toBeNaN();
    expect(presignExpiryFieldValue("900")).toBe(900);
    expect(presignExpiryDialogValue(900)).toBe(900);
  });
});
