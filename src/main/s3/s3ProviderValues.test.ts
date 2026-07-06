import { describe, expect, it } from "vitest";
import {
  commonPrefixToRow,
  dateToIsoString,
  definedChecksum,
  normalizeOptionalHeaderValue,
  normalizeOptionalProviderString,
  objectToRow,
  providerContinuationToken,
  providerNonNegativeNumber,
  providerString,
  providerStringRecord,
  providerTagSet,
} from "./s3ProviderValues.js";

describe("s3ProviderValues", () => {
  it("maps provider prefixes and objects to stable rows", () => {
    expect(commonPrefixToRow({ Prefix: "logs/" }, "")).toEqual(
      expect.objectContaining({
        id: "prefix:logs/",
        type: "prefix",
        key: "logs/",
        displayName: "logs",
      }),
    );
    expect(commonPrefixToRow({ Prefix: "" }, "")).toBeUndefined();

    expect(
      objectToRow(
        {
          Key: "logs/file.txt",
          Size: 12,
          LastModified: new Date("2026-06-30T12:00:00.000Z"),
          ETag: ' "etag" ',
          StorageClass: " STANDARD " as never,
        },
        "logs/",
      ),
    ).toEqual(
      expect.objectContaining({
        id: "object:logs/file.txt",
        type: "object",
        key: "logs/file.txt",
        displayName: "file.txt",
        size: 12,
        lastModified: "2026-06-30T12:00:00.000Z",
        etag: '"etag"',
        storageClass: "STANDARD",
      }),
    );
    expect(objectToRow({ Key: "empty-folder/", Size: 0 }, "")).toEqual(
      expect.objectContaining({
        id: "folder-marker:empty-folder/",
        type: "folder-marker",
        displayName: "empty-folder",
      }),
    );
    expect(objectToRow({ Key: undefined }, "")).toBeUndefined();
  });

  it("normalizes provider primitive values conservatively", () => {
    expect(providerString(" value ")).toBe(" value ");
    expect(providerString(123)).toBeUndefined();
    expect(normalizeOptionalProviderString(" value ")).toBe("value");
    expect(normalizeOptionalProviderString(" ")).toBeUndefined();
    expect(normalizeOptionalHeaderValue(" text/plain ")).toBe("text/plain");
    expect(providerContinuationToken(" next ")).toBe("next");
    expect(providerContinuationToken(" ")).toBeUndefined();
    expect(providerNonNegativeNumber(0)).toBe(0);
    expect(providerNonNegativeNumber(12)).toBe(12);
    expect(providerNonNegativeNumber(-1)).toBeUndefined();
    expect(providerNonNegativeNumber(Number.NaN)).toBeUndefined();
  });

  it("normalizes provider string records and tag sets", () => {
    expect(
      providerStringRecord({
        " owner ": "ops",
        Owner: "duplicate",
        empty: "",
        bad: 123,
        " ": "ignored",
      }),
    ).toEqual({
      empty: "",
      owner: "ops",
    });
    expect(providerStringRecord(null)).toEqual({});

    expect(
      providerTagSet([
        { Key: "env", Value: "prod" },
        { Key: "empty", Value: "" },
        { Key: "flag" },
        { Key: " ", Value: "ignored" },
        { Key: "bad", Value: 123 },
        "malformed",
      ]),
    ).toEqual([
      { Key: "env", Value: "prod" },
      { Key: "empty", Value: "" },
      { Key: "flag", Value: "" },
    ]);
    expect(providerTagSet({ TagSet: [] })).toEqual([]);
  });

  it("normalizes dates and checksum maps", () => {
    expect(dateToIsoString(new Date("2026-06-30T12:00:00.000Z"))).toBe("2026-06-30T12:00:00.000Z");
    expect(dateToIsoString(new Date(Number.NaN))).toBeUndefined();
    expect(dateToIsoString("2026-06-30T12:00:00.000Z")).toBeUndefined();

    expect(
      definedChecksum({
        crc32: " crc32-base64 ",
        crc32c: "",
        sha1: 123,
        sha256: "sha256-base64",
      }),
    ).toEqual({
      crc32: "crc32-base64",
      sha256: "sha256-base64",
    });
    expect(definedChecksum({ crc32: " ", sha256: 123 })).toBeUndefined();
  });
});
