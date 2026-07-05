import { describe, expect, it } from "vitest";
import { tagDialogFormValues } from "./useTagDialogForm.js";

describe("useTagDialogForm helpers", () => {
  it("projects stored tag text into form defaults", () => {
    expect(tagDialogFormValues("env=prod\nteam=platform")).toEqual({
      tags: "env=prod\nteam=platform",
    });
  });
});
