import { describe, expect, it } from "vitest";
import { escapeKeyForDisplay, makeObjectRow } from "./modelObjectRows.js";
import { filterRows, sortRows } from "./modelRowCollections.js";
import { sanitizeControlText } from "./modelTextEscaping.js";

describe("shared model row display names", () => {
  it("keeps ambiguous S3 prefix, object, and folder-marker rows distinct", () => {
    expect(makeObjectRow({ key: "foo", prefix: "", type: "object" })).toEqual(
      expect.objectContaining({
        id: "object:foo",
        displayName: "foo",
      }),
    );
    expect(makeObjectRow({ key: "foo/", prefix: "", type: "prefix" })).toEqual(
      expect.objectContaining({
        id: "prefix:foo/",
        displayName: "foo",
      }),
    );
    expect(makeObjectRow({ key: "foo/", prefix: "", type: "folder-marker" })).toEqual(
      expect.objectContaining({
        id: "folder-marker:foo/",
        displayName: "foo",
      }),
    );
    expect(makeObjectRow({ key: "foo//bar", prefix: "foo/", type: "object" }).displayName).toBe(
      "bar",
    );
    expect(makeObjectRow({ key: "foo//", prefix: "foo/", type: "prefix" }).displayName).toBe("/");
    expect(makeObjectRow({ key: "outside", prefix: "foo/", type: "prefix" }).displayName).toBe(
      "outside",
    );
    expect(
      makeObjectRow({ key: "outside", prefix: "foo/", type: "folder-marker" }).displayName,
    ).toBe("outside");
    expect(makeObjectRow({ key: "raw-key", prefix: "raw-key", type: "object" }).displayName).toBe(
      "raw-key",
    );
  });

  it("keeps root-like prefix and folder-marker rows readable", () => {
    const prefix = makeObjectRow({ key: "logs/", prefix: "logs/", type: "prefix" });
    const marker = makeObjectRow({ key: "/", prefix: "", type: "folder-marker" });

    expect(prefix).toEqual(
      expect.objectContaining({
        key: "logs/",
        displayName: "/",
      }),
    );
    expect(marker).toEqual(
      expect.objectContaining({
        key: "/",
        displayName: "/",
      }),
    );
  });

  it("renders row display names safely without changing raw S3 keys", () => {
    const rawKey = "prefix/ report\n\u001b[31m\t.txt ";
    const object = makeObjectRow({ key: rawKey, prefix: "prefix/", type: "object" });
    expect(object.key).toBe(rawKey);
    expect(object.displayName).toBe("\\u0020report\\n\\u001b[31m\\t.txt\\u0020");

    expect(makeObjectRow({ key: "prefix/  spaced  /", prefix: "prefix/", type: "prefix" })).toEqual(
      expect.objectContaining({ displayName: "\\u0020\\u0020spaced\\u0020\\u0020" }),
    );
    expect(
      makeObjectRow({ key: "prefix/\\name\u009b/", prefix: "prefix/", type: "folder-marker" }),
    ).toEqual(expect.objectContaining({ displayName: "\\\\name\\u009b" }));
  });

  it.each([
    { key: "prefix/mark\u061ctext", displayName: "mark\\u061ctext" },
    { key: "prefix/invoice\u202etxt.exe", displayName: "invoice\\u202etxt.exe" },
    { key: "prefix/left\u2066middle\u2069right", displayName: "left\\u2066middle\\u2069right" },
    { key: "prefix/a\u200eb\u200fc\u2028d", displayName: "a\\u200eb\\u200fc\\u2028d" },
    { key: "prefix/\u05e9\u05dc\u05d5\u05dd.txt", displayName: "\u05e9\u05dc\u05d5\u05dd.txt" },
    {
      key: "prefix/\u0645\u0631\u062d\u0628\u0627.txt",
      displayName: "\u0645\u0631\u062d\u0628\u0627.txt",
    },
  ])("escapes bidi formatting but keeps RTL letters in $key", ({ key, displayName }) => {
    expect(makeObjectRow({ key, prefix: "prefix/", type: "object" }).displayName).toBe(displayName);
  });

  it("escapes bidirectional formatting in inspector keys but not preview text", () => {
    expect(escapeKeyForDisplay("folder/invoice\u202etxt.exe")).toBe("folder/invoice\\u202etxt.exe");
    expect(sanitizeControlText("invoice\u202etxt.exe")).toBe("invoice\u202etxt.exe");
  });
});

describe("shared model row sorting and filtering", () => {
  it.each([
    { direction: "asc", names: ["part2", "part10"] },
    { direction: "desc", names: ["part10", "part2"] },
  ] as const)(
    "sorts names naturally in $direction order within each row type",
    ({ direction, names }) => {
      const rows = (["object", "folder-marker", "prefix"] as const).flatMap((type) =>
        ["part10", "part2"].map((name) =>
          makeObjectRow({ key: type === "object" ? name : `${name}/`, prefix: "", type }),
        ),
      );
      const originalRows = [...rows];

      expect(sortRows(rows, "name", direction).map((row) => row.id)).toEqual(
        ["prefix", "folder-marker", "object"].flatMap((type) =>
          names.map((name) => `${type}:${name}${type === "object" ? "" : "/"}`),
        ),
      );
      expect(rows).toEqual(originalRows);
    },
  );

  it.each(["asc", "desc"] as const)(
    "preserves input order for case, accent, and numeric name ties in %s order",
    (direction) => {
      const names = ["résumé2.txt", "RESUME02.txt", "resume2.txt", "Résumé2.txt"];
      const rows = names.map((key) => makeObjectRow({ key, prefix: "", type: "object" }));

      expect(sortRows(rows, "name", direction)).toEqual(rows);
      expect(sortRows(rows.toReversed(), "name", direction)).toEqual(rows.toReversed());
    },
  );

  it("sorts prefixes above objects and filters loaded rows", () => {
    const rows = [
      makeObjectRow({
        key: "older.bin",
        prefix: "",
        type: "object",
        size: 200,
        lastModified: "2026-01-01T00:00:00.000Z",
      }),
      makeObjectRow({
        key: "newer.bin",
        prefix: "",
        type: "object",
        size: 100,
        lastModified: "2026-02-01T00:00:00.000Z",
      }),
      makeObjectRow({
        key: "folder/",
        prefix: "",
        type: "folder-marker",
        size: 0,
        lastModified: "2026-03-01T00:00:00.000Z",
      }),
      makeObjectRow({
        key: "a/",
        prefix: "",
        type: "prefix",
        lastModified: "2026-04-01T00:00:00.000Z",
      }),
    ];
    expect(sortRows(rows, "name", "asc").map((row) => row.key)).toEqual([
      "a/",
      "folder/",
      "newer.bin",
      "older.bin",
    ]);
    expect(sortRows(rows, "size", "desc").map((row) => row.key)).toEqual([
      "a/",
      "folder/",
      "older.bin",
      "newer.bin",
    ]);
    expect(sortRows(rows, "lastModified", "desc").map((row) => row.key)).toEqual([
      "a/",
      "folder/",
      "newer.bin",
      "older.bin",
    ]);
    expect(filterRows(rows, "newer").map((row) => row.key)).toEqual(["newer.bin"]);
  });

  it("sorts additional table columns and filters by multiple loaded-row terms", () => {
    const rows = [
      makeObjectRow({
        key: "logs/cold.bin",
        prefix: "logs/",
        type: "object",
        storageClass: "GLACIER",
        contentType: "application/octet-stream",
      }),
      makeObjectRow({
        key: "logs/hot.json",
        prefix: "logs/",
        type: "object",
        size: 50,
        storageClass: "STANDARD",
        contentType: "application/json",
      }),
      makeObjectRow({
        key: "logs/archive/",
        prefix: "logs/",
        type: "prefix",
      }),
      makeObjectRow({
        key: "logs/marker/",
        prefix: "logs/",
        type: "folder-marker",
        storageClass: "STANDARD",
      }),
    ];

    expect(sortRows(rows, "type", "asc").map((row) => row.type)).toEqual([
      "prefix",
      "folder-marker",
      "object",
      "object",
    ]);
    expect(sortRows(rows, "storageClass", "asc").map((row) => row.key)).toEqual([
      "logs/archive/",
      "logs/marker/",
      "logs/cold.bin",
      "logs/hot.json",
    ]);
    expect(sortRows(rows, "size", "asc").map((row) => row.key)).toEqual([
      "logs/archive/",
      "logs/marker/",
      "logs/cold.bin",
      "logs/hot.json",
    ]);
    expect(filterRows(rows, "json hot").map((row) => row.key)).toEqual(["logs/hot.json"]);
    expect(filterRows(rows, "standard")).toEqual([]);
  });

  it("sorts rows with missing provider metadata predictably", () => {
    const rows = [
      makeObjectRow({
        key: "logs/known.bin",
        prefix: "logs/",
        type: "object",
        size: 1,
        lastModified: "2026-06-08T12:00:00.000Z",
        storageClass: "STANDARD",
      }),
      makeObjectRow({
        key: "logs/unknown.bin",
        prefix: "logs/",
        type: "object",
      }),
    ];
    const reversedRows = rows.toReversed();

    expect(sortRows(rows, "size", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(rows, "size", "desc").map((row) => row.key)).toEqual([
      "logs/known.bin",
      "logs/unknown.bin",
    ]);
    expect(sortRows(rows, "lastModified", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(rows, "lastModified", "desc").map((row) => row.key)).toEqual([
      "logs/known.bin",
      "logs/unknown.bin",
    ]);
    expect(sortRows(rows, "storageClass", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(rows, "storageClass", "desc").map((row) => row.key)).toEqual([
      "logs/known.bin",
      "logs/unknown.bin",
    ]);
    expect(sortRows(reversedRows, "lastModified", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
    expect(sortRows(reversedRows, "storageClass", "asc").map((row) => row.key)).toEqual([
      "logs/unknown.bin",
      "logs/known.bin",
    ]);
  });
});
