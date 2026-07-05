import { describe, expect, it } from "vitest";
import { filterRows, makeObjectRow, sortRows } from "./model.js";

describe("shared model row helpers", () => {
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
    const reversedRows = [...rows].reverse();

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
