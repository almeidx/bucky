import { describe, expect, it } from "vitest";
import { parentPrefix, parseJumpInput } from "./s3DirectJump.js";

describe("s3DirectJump", () => {
  it("parses raw direct-jump keys against the current bucket", () => {
    expect(parseJumpInput("bucket", "folder/report.txt")).toEqual({
      bucket: "bucket",
      key: "folder/report.txt",
    });
    expect(parseJumpInput("bucket", "/")).toEqual({ bucket: "bucket", key: "" });
    expect(parseJumpInput("bucket", " report.txt ")).toEqual({
      bucket: "bucket",
      key: " report.txt ",
    });
  });

  it("parses s3 URI jumps case-insensitively while preserving literal keys", () => {
    expect(parseJumpInput("bucket", "S3://archive/folder/ report%2Dfinal.txt ")).toEqual({
      bucket: "archive",
      key: "folder/ report%2Dfinal.txt ",
    });
    expect(parseJumpInput("bucket", "s3://archive")).toEqual({
      bucket: "archive",
      key: "",
    });
    expect(parseJumpInput("bucket", "s3://archive/")).toEqual({
      bucket: "archive",
      key: "",
    });
  });

  it("decodes and trims only the s3 URI bucket segment", () => {
    expect(parseJumpInput("bucket", "s3:// reports%2Darchive /folder/report.txt")).toEqual({
      bucket: "reports-archive",
      key: "folder/report.txt",
    });
    expect(parseJumpInput("bucket", "s3://bad%ZZ/folder/report.txt")).toEqual({
      bucket: "bad%ZZ",
      key: "folder/report.txt",
    });
  });

  it("rejects malformed s3 URI bucket segments before provider calls", () => {
    expect(() => parseJumpInput("bucket", "s3:///folder")).toThrow(
      "S3 URI bucket must not be empty.",
    );
    expect(() => parseJumpInput("bucket", "s3://reports%2Farchive/folder")).toThrow(
      "S3 URI bucket must not contain path separators.",
    );
  });

  it("derives parent prefixes from object keys", () => {
    expect(parentPrefix("report.txt")).toBe("");
    expect(parentPrefix("folder/report.txt")).toBe("folder/");
    expect(parentPrefix("folder/sub/report.txt")).toBe("folder/sub/");
    expect(parentPrefix("folder/")).toBe("folder/");
  });
});
