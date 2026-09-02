import { describe, expect, it, vi } from "vitest";
import { createObjectKey, createObjectNameError } from "./modelCreateObject.js";
import { createId } from "./modelDefaults.js";
import {
  integrityDecision,
  isBucketVersioningVisible,
  isMultipartEtag,
  isSinglePartMd5Etag,
} from "./modelIntegrity.js";
import {
  downloadSelectionRoot,
  localRelativePathForKey,
  sanitizeLocalPathSegment,
} from "./modelLocalPaths.js";
import { escapeKeyForDisplay } from "./modelObjectRows.js";
import { parentPrefixFor } from "./modelPathHelpers.js";
import { deleteConfirmationPlan, estimateLoadAll } from "./modelPlans.js";
import { sanitizeControlText } from "./modelTextEscaping.js";

describe("shared model invariants", () => {
  it("creates deterministic fallback ids when randomUUID is unavailable", () => {
    const originalCryptoDescriptor = Object.getOwnPropertyDescriptor(globalThis, "crypto");
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(1234567890);
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.25);

    try {
      Object.defineProperty(globalThis, "crypto", {
        configurable: true,
        value: {},
      });

      expect(createId<"TabId">("tab")).toBe(
        `tab_${(1234567890).toString(36)}-${(0.25).toString(36).slice(2)}`,
      );
    } finally {
      nowSpy.mockRestore();
      randomSpy.mockRestore();
      if (originalCryptoDescriptor) {
        Object.defineProperty(globalThis, "crypto", originalCryptoDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, "crypto");
      }
    }
  });

  it("escapes raw keys and control characters", () => {
    expect(escapeKeyForDisplay("a\nb\u0001")).toBe("a\\nb\\u0001");
    expect(escapeKeyForDisplay(" key ")).toBe("\\u0020key\\u0020");
    expect(escapeKeyForDisplay("a\rb")).toBe("a\\rb");
    expect(sanitizeControlText("safe\r\u001b[31m\u0000\nnext")).toBe(
      "safe\\u000d\\u001b[31m\\u0000\nnext",
    );
  });

  it("sanitizes local path segments without traversal", () => {
    expect(localRelativePathForKey("prefix/../evil\nname.txt", "prefix/")).toEqual([
      "_",
      "evil_name.txt",
    ]);
    expect(sanitizeLocalPathSegment("NUL")).toBe("_");
    expect(sanitizeLocalPathSegment("NUL.txt")).toBe("_");
    expect(sanitizeLocalPathSegment("com1.log")).toBe("_");
    expect(sanitizeLocalPathSegment("LPT9.csv")).toBe("_");
    expect(sanitizeLocalPathSegment(" ..\\nested/path\t ")).toBe("__nested_path_");
    expect(localRelativePathForKey("/")).toEqual(["_"]);
    expect(localRelativePathForKey("prefix/", "prefix/")).toEqual(["_"]);
  });

  it("roots download selections at the common parent of the selected items", () => {
    expect(downloadSelectionRoot([], [])).toBe("");
    expect(downloadSelectionRoot(["manifest.json"], [])).toBe("");
    expect(downloadSelectionRoot(["logs/2026/app.log"], [])).toBe("logs/2026/");
    expect(downloadSelectionRoot([], ["logs/2026/"])).toBe("logs/");
    expect(downloadSelectionRoot(["logs/app.log"], ["logs/2026/"])).toBe("logs/");
    expect(downloadSelectionRoot(["logs/a.log", "logs/2026/b.log"], [])).toBe("logs/");
    expect(downloadSelectionRoot(["logs-a/x.log", "logs-b/x.log"], [])).toBe("");
    expect(downloadSelectionRoot(["a/b/x.log", "a/bc/x.log"], [])).toBe("a/");
    expect(downloadSelectionRoot(["/"], [])).toBe("");
  });

  it("calculates parent prefixes for explorer navigation", () => {
    expect(parentPrefixFor("")).toBe("");
    expect(parentPrefixFor("configs/")).toBe("");
    expect(parentPrefixFor("configs/database/")).toBe("configs/");
    expect(parentPrefixFor("configs/database")).toBe("configs/");
    expect(parentPrefixFor("configs//nested/")).toBe("configs//");
  });

  it("detects integrity modes without treating multipart ETags as MD5", () => {
    expect(isSinglePartMd5Etag('"d41d8cd98f00b204e9800998ecf8427e"')).toBe(true);
    expect(isMultipartEtag('"abc-4"')).toBe(true);
    expect(isMultipartEtag("")).toBe(false);
    expect(isMultipartEtag()).toBe(false);
    expect(isSinglePartMd5Etag('"abc-4"')).toBe(false);
    expect(isSinglePartMd5Etag("")).toBe(false);
    expect(isSinglePartMd5Etag()).toBe(false);
    expect(integrityDecision({})).toBe("length-only");
    expect(integrityDecision({ etag: '"abc-4"' })).toBe("length-only");
    expect(integrityDecision({ checksum: { sha256: "abc" } })).toBe("checksum");
  });

  it("treats enabled and suspended bucket versioning as visible", () => {
    expect(isBucketVersioningVisible("Enabled")).toBe(true);
    expect(isBucketVersioningVisible(" suspended ")).toBe(true);
    expect(isBucketVersioningVisible("Suspended")).toBe(true);
    expect(isBucketVersioningVisible(undefined)).toBe(false);
    expect(isBucketVersioningVisible("")).toBe(false);
  });

  it("uses typed confirmation for recursive deletes", () => {
    const plan = deleteConfirmationPlan({ bucket: "bucket", keys: [], prefixes: ["logs/"] });
    expect(plan.level).toBe("typed");
    expect(plan.typedValue).toBe("logs/");
    expect(plan.message).toBe("Review the captured recursive delete request.");
  });

  it("keeps versioning and empty-selection delete confirmation wording explicit", () => {
    const versioned = deleteConfirmationPlan({
      bucket: "bucket",
      keys: ["archive.bin"],
      prefixes: [],
      versioningStatus: "versioned",
    });
    const empty = deleteConfirmationPlan({ bucket: "bucket", keys: [], prefixes: [] });

    expect(versioned.versioningWarning).toContain("delete marker");
    expect(versioned.versioningWarning).toContain("does not purge previous versions");
    expect(empty).toEqual(
      expect.objectContaining({
        level: "plain",
        message: "Review the captured delete request.",
        preview: [],
      }),
    );
  });

  it("names the count for small multi-object delete confirmations", () => {
    const plan = deleteConfirmationPlan({
      bucket: "bucket",
      keys: ["a", "b"],
      prefixes: [],
    });
    expect(plan.level).toBe("plain");
    expect(plan.message).toBe("Review the captured delete request.");
    expect(plan.preview).toEqual([
      { key: "a", type: "Object" },
      { key: "b", type: "Object" },
    ]);
  });

  it("uses count and bucket-name confirmation for wider delete blast radius", () => {
    const countPlan = deleteConfirmationPlan({
      bucket: "bucket",
      keys: ["a", "b", "c", "d", "e", "f"],
      prefixes: [],
    });
    expect(countPlan.level).toBe("count");
    expect(countPlan.message).toBe("Review the captured delete request.");

    const multiPrefixPlan = deleteConfirmationPlan({
      bucket: "bucket",
      keys: [],
      prefixes: ["logs/", "tmp/"],
    });
    expect(multiPrefixPlan.level).toBe("typed");
    expect(multiPrefixPlan.typedValue).toBe("bucket");
    expect(multiPrefixPlan.message).toBe("Review the captured recursive delete request.");
  });

  it("estimates load-all cost for partial and complete loaded sets", () => {
    const partial = estimateLoadAll(2500, true);
    const complete = estimateLoadAll(2500, false);

    expect(partial.estimatedObjects).toBe(10_000);
    expect(partial.estimatedListRequests).toBe(10);
    expect(partial.message).toContain("LIST requests");
    expect(partial.message).toContain("RAM");
    expect(complete.estimatedObjects).toBe(2500);
    expect(complete.estimatedListRequests).toBe(3);
  });
});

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
