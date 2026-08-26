import { describe, expect, it } from "vitest";
import { makeObjectRow } from "./modelObjectRows.js";
import { buildRenamePlan, renameDestinationKeyForRow } from "./modelRenamePlan.js";

describe("shared rename model planning", () => {
  it("plans move as copy then delete and flags large objects", () => {
    const plan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "b",
      sourcePrefix: "old/",
      destinationPrefix: "new/",
      rows: [
        makeObjectRow({
          key: "old/file.bin",
          prefix: "old/",
          type: "object",
          size: 6 * 1024 * 1024 * 1024,
        }),
      ],
    });
    expect(plan.items[0]?.destinationKey).toBe("new/file.bin");
    expect(plan.items[0]?.deleteOriginalAfterCopy).toBe(true);
    expect(plan.remoteConflictPolicy).toBe("cancel");
    expect(plan.requiresMultipartCopy).toBe(true);
  });

  it("plans copy without deleting source objects", () => {
    const plan = buildRenamePlan({
      operation: "copy",
      sourceBucket: "a",
      destinationBucket: "b",
      sourcePrefix: "old/",
      destinationPrefix: "new/",
      rows: [
        makeObjectRow({
          key: "old/file.bin",
          prefix: "old/",
          type: "object",
          size: 6 * 1024 * 1024 * 1024,
        }),
        makeObjectRow({ key: "old/folder/", prefix: "old/", type: "prefix" }),
      ],
    });

    expect(plan.operation).toBe("copy");
    expect(plan.items[0]?.destinationKey).toBe("new/file.bin");
    expect(plan.items[0]?.deleteOriginalAfterCopy).toBe(false);
    expect(plan.prefixItems).toEqual([
      {
        sourcePrefix: "old/folder/",
        destinationPrefix: "new/",
      },
    ]);
    expect(plan.warning).toContain("leaves originals in place");
  });

  it("plans folder-marker object moves without dropping the trailing slash", () => {
    const plan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "b",
      currentPrefix: "logs/",
      destinationPrefix: "archive/",
      rows: [
        makeObjectRow({ key: "logs/cache/", prefix: "logs/", type: "folder-marker", size: 0 }),
      ],
    });

    expect(plan.items).toEqual([
      expect.objectContaining({
        sourceKey: "logs/cache/",
        destinationKey: "archive/cache/",
      }),
    ]);
    expect(plan.prefixItems).toEqual([]);
  });

  it("plans recursive prefix moves without dropping prefix selections", () => {
    const plan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "b",
      sourcePrefix: "configs/",
      destinationPrefix: "archive/",
      rows: [makeObjectRow({ key: "configs/", prefix: "", type: "prefix" })],
    });

    expect(plan.items).toEqual([]);
    expect(plan.prefixItems).toEqual([
      {
        sourcePrefix: "configs/",
        destinationPrefix: "archive/",
      },
    ]);
    expect(plan.warning).toContain("copy followed by delete");
  });

  it("plans rename defaults without inventing prefixes or multipart requirements", () => {
    const objectPlan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "a",
      rows: [makeObjectRow({ key: "logs/report.txt", prefix: "logs/", type: "object" })],
    });
    const prefixPlan = buildRenamePlan({
      sourceBucket: "a",
      destinationBucket: "a",
      rows: [makeObjectRow({ key: "logs/", prefix: "", type: "prefix" })],
    });

    expect(objectPlan.items).toEqual([
      expect.objectContaining({
        sourceKey: "logs/report.txt",
        destinationKey: "report.txt",
        deleteOriginalAfterCopy: true,
      }),
    ]);
    expect(objectPlan.requiresMultipartCopy).toBe(false);
    expect(prefixPlan.prefixItems).toEqual([
      {
        sourcePrefix: "logs/",
        destinationPrefix: "",
      },
    ]);
    expect(
      renameDestinationKeyForRow(makeObjectRow({ key: "logs/", prefix: "", type: "prefix" }), ""),
    ).toBe("logs/");
    expect(
      renameDestinationKeyForRow(makeObjectRow({ key: "/", prefix: "", type: "object" }), ""),
    ).toBe("/");
  });

  it("omits the optional top-level destination prefix for bucket-root plans", () => {
    const plan = buildRenamePlan({
      operation: "copy",
      sourceBucket: "source",
      destinationBucket: "destination",
      destinationPrefix: "",
      rows: [
        makeObjectRow({ key: "manifest.json", prefix: "", type: "object" }),
        makeObjectRow({ key: "configs/", prefix: "", type: "prefix" }),
      ],
    });

    expect(plan).not.toHaveProperty("destinationPrefix");
    expect(plan.items[0]?.destinationKey).toBe("manifest.json");
    expect(plan.prefixItems).toEqual([{ sourcePrefix: "configs/", destinationPrefix: "" }]);
  });
});
