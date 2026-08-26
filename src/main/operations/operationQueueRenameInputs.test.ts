import { describe, expect, it } from "vitest";
import { normalizeRenamePlan } from "./operationQueueRenameInputs.js";

describe("operation queue rename input normalization", () => {
  it("normalizes rename plans", () => {
    expect(
      normalizeRenamePlan({
        sourceBucket: " source ",
        destinationBucket: " dest ",
        remoteConflictPolicy: "overwrite",
        items: [
          {
            sourceKey: " old/a.txt ",
            destinationKey: " new/a.txt ",
            size: 5,
            deleteOriginalAfterCopy: true,
          },
        ],
        prefixItems: [{ sourcePrefix: " old/ ", destinationPrefix: " new/ " }],
        sourcePrefix: " old/ ",
        destinationPrefix: " new/ ",
        requiresMultipartCopy: false,
        warning: " copy then delete ",
      }),
    ).toEqual({
      operation: "move",
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: " old/a.txt ",
          destinationKey: " new/a.txt ",
          size: 5,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [{ sourcePrefix: " old/ ", destinationPrefix: " new/ " }],
      sourcePrefix: " old/ ",
      destinationPrefix: " new/ ",
      requiresMultipartCopy: false,
      warning: "copy then delete",
    });
  });

  it("rejects malformed rename plans", () => {
    const validPlan = {
      sourceBucket: "source",
      destinationBucket: "dest",
      remoteConflictPolicy: "overwrite",
      items: [
        {
          sourceKey: "old/a.txt",
          destinationKey: "new/a.txt",
          size: 5,
          deleteOriginalAfterCopy: true,
        },
      ],
      prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
      requiresMultipartCopy: false,
      warning: "copy then delete",
    };

    expect(() => normalizeRenamePlan(undefined)).toThrow("Rename plan must be an object");
    expect(() => normalizeRenamePlan({ ...validPlan, remoteConflictPolicy: "rename" })).toThrow(
      "Remote conflict policy is invalid",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, operation: "sync" })).toThrow(
      "Remote copy operation is invalid",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, sourceBucket: 123 })).toThrow(
      "Source bucket must be a string",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, destinationBucket: 123 })).toThrow(
      "Destination bucket must be a string",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, items: {} })).toThrow(
      "Rename items must be an array",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, items: ["old/a.txt"] })).toThrow(
      "Rename items must contain only objects",
    );
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ ...validPlan.items[0], sourceKey: 123 }],
      }),
    ).toThrow("Object key must be a string");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ ...validPlan.items[0], sourceKey: "" }],
      }),
    ).toThrow("Object key must not be empty");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ ...validPlan.items[0], destinationKey: 123 }],
      }),
    ).toThrow("Destination object key must be a string");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ ...validPlan.items[0], destinationKey: "" }],
      }),
    ).toThrow("Destination object key must not be empty");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ sourceKey: "old/a.txt", destinationKey: "new/a.txt", size: 5 }],
      }),
    ).toThrow("Rename items must declare whether to delete the original after copy");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ ...validPlan.items[0], size: -1 }],
      }),
    ).toThrow("Object size must be a non-negative number");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        items: [{ ...validPlan.items[0], deleteOriginalAfterCopy: false }],
      }),
    ).toThrow("Rename item delete behavior must match the remote copy operation");
    expect(() => normalizeRenamePlan({ ...validPlan, prefixItems: {} })).toThrow(
      "Rename prefix items must be an array",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, prefixItems: ["old/"] })).toThrow(
      "Rename prefix items must contain only objects",
    );
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        prefixItems: [{ sourcePrefix: 123, destinationPrefix: "new/" }],
      }),
    ).toThrow("Source prefix must be a string");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        prefixItems: [{ sourcePrefix: "", destinationPrefix: "" }],
      }),
    ).toThrow("Source prefix must not be empty");
    expect(() =>
      normalizeRenamePlan({
        ...validPlan,
        prefixItems: [{ sourcePrefix: "old/", destinationPrefix: 123 }],
      }),
    ).toThrow("Destination prefix must be a string");
    expect(() => normalizeRenamePlan({ ...validPlan, requiresMultipartCopy: "false" })).toThrow(
      "Requires multipart copy must be a boolean",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, warning: 123 })).toThrow(
      "Rename warning must be a string",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, sourcePrefix: 123 })).toThrow(
      "Source prefix must be a string",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, sourcePrefix: " " })).toThrow(
      "Source prefix must not be empty",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, destinationPrefix: 123 })).toThrow(
      "Destination prefix must be a string",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, destinationPrefix: " " })).toThrow(
      "Destination prefix must not be empty",
    );
    expect(() => normalizeRenamePlan({ ...validPlan, items: [], prefixItems: [] })).toThrow(
      "Rename plan must include at least one object or prefix",
    );
    expect(() =>
      normalizeRenamePlan({
        sourceBucket: validPlan.sourceBucket,
        destinationBucket: validPlan.destinationBucket,
        remoteConflictPolicy: validPlan.remoteConflictPolicy,
        items: [],
        requiresMultipartCopy: validPlan.requiresMultipartCopy,
        warning: validPlan.warning,
      }),
    ).toThrow("Rename plan must include at least one object or prefix");
  });

  it.each(["move", "copy"] as const)(
    "rejects same-bucket identical object destinations for %s",
    (operation) => {
      expect(() =>
        normalizeRenamePlan({
          operation,
          sourceBucket: "source",
          destinationBucket: "source",
          remoteConflictPolicy: "overwrite",
          items: [
            {
              sourceKey: "manifest.json",
              destinationKey: "manifest.json",
              deleteOriginalAfterCopy: operation === "move",
            },
          ],
          requiresMultipartCopy: false,
          warning: "review",
        }),
      ).toThrow(`${operation === "copy" ? "Copy" : "Move"} destination must differ`);
    },
  );

  it.each([
    { destinationPrefix: "configs/", label: "itself" },
    { destinationPrefix: "configs/archive/", label: "a descendant" },
  ])("rejects recursive same-bucket destinations into $label", ({ destinationPrefix }) => {
    expect(() =>
      normalizeRenamePlan({
        operation: "copy",
        sourceBucket: "source",
        destinationBucket: "source",
        remoteConflictPolicy: "cancel",
        items: [],
        prefixItems: [{ sourcePrefix: "configs/", destinationPrefix }],
        requiresMultipartCopy: false,
        warning: "review",
      }),
    ).toThrow("Copy destination must be outside every selected source prefix");
  });

  it("rejects a recursive destination beneath any selected source prefix", () => {
    expect(() =>
      normalizeRenamePlan({
        operation: "move",
        sourceBucket: "source",
        destinationBucket: "source",
        remoteConflictPolicy: "cancel",
        items: [],
        prefixItems: [
          { sourcePrefix: "configs/", destinationPrefix: "archive/" },
          { sourcePrefix: "database/", destinationPrefix: "database/archive/" },
        ],
        requiresMultipartCopy: false,
        warning: "review",
      }),
    ).toThrow("Move destination must be outside every selected source prefix");
  });

  it.each([
    {
      caseName: "an identical-looking prefix in another bucket",
      destinationBucket: "archive",
      destinationPrefix: "configs/",
    },
    {
      caseName: "a destination outside the source subtree",
      destinationBucket: "source",
      destinationPrefix: "archive/configs/",
    },
  ])("accepts $caseName", ({ destinationBucket, destinationPrefix }) => {
    expect(
      normalizeRenamePlan({
        operation: "move",
        sourceBucket: "source",
        destinationBucket,
        remoteConflictPolicy: "cancel",
        items: [],
        prefixItems: [{ sourcePrefix: "configs/", destinationPrefix }],
        requiresMultipartCopy: false,
        warning: "review",
      }),
    ).toMatchObject({ destinationBucket, prefixItems: [{ destinationPrefix }] });
  });
});
