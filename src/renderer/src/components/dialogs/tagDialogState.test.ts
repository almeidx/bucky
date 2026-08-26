import { describe, expect, it } from "vitest";
import { tagDialogHasChanges, tagDialogWarnings } from "./tagDialogState.js";

describe("tagDialogWarnings", () => {
  it.each([
    {
      name: "tag edits that exceed the S3 object tag limit",
      input: Array.from({ length: 11 }, (_, index) => `key${index}=value`).join("\n"),
      warnings: [expect.stringContaining("at most 10 tags")],
    },
    {
      name: "duplicate tag keys",
      input: "Env=stage\nenv=prod",
      warnings: ["Tag keys are case-insensitive and must be unique."],
    },
    {
      name: "valid tags",
      input: "env=stage\nteam=platform",
      warnings: [],
    },
  ])("reports $name", ({ input, warnings }) => {
    expect(tagDialogWarnings(input)).toEqual(warnings);
  });
});

describe("tagDialogHasChanges", () => {
  it("compares the parsed tag set without line order or surrounding whitespace", () => {
    const original = { env: "prod", team: "platform" };

    expect(tagDialogHasChanges(" team = platform \n env = prod ", original)).toBe(false);
    expect(tagDialogHasChanges("env=stage\nteam=platform", original)).toBe(true);
  });
});
