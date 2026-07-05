import { describe, expect, it } from "vitest";
import { makeObjectRow } from "./model.js";

describe("shared model object rows", () => {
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
});
