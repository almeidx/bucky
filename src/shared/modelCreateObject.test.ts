import { describe, expect, it } from "vitest";
import { createObjectKey, createObjectNameError } from "./model.js";

describe("shared create object model", () => {
  it("builds exact folder-marker and zero-byte file keys", () => {
    expect(createObjectKey("", "notes", "folder")).toBe("notes/");
    expect(createObjectKey("projects/", "readme.txt", "text-file")).toBe("projects/readme.txt");
  });

  it.each([
    ["", "Enter a folder name."],
    [" notes", "Names cannot start or end with whitespace."],
    ["..", "Choose a name other than “.” or “..”."],
    ["nested/name", "Names cannot contain a slash."],
    ["line\nbreak", "Names cannot contain control or bidirectional formatting characters."],
    [
      "invoice\u202etxt.exe",
      "Names cannot contain control or bidirectional formatting characters.",
    ],
  ])("rejects an unsafe folder name %j", (name, message) => {
    expect(createObjectNameError(name, "", "folder")).toBe(message);
  });

  it("enforces the S3 UTF-8 key limit and a navigable prefix shape", () => {
    expect(createObjectNameError("a".repeat(1_025), "", "text-file")).toBe(
      "The full object key must be at most 1,024 UTF-8 bytes.",
    );
    expect(() => createObjectKey("not-a-prefix", "notes", "folder")).toThrow(
      "Prefix must be empty or end with a slash.",
    );
  });
});
