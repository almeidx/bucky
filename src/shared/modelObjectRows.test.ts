import { describe, expect, it } from "vitest";
import { escapeKeyForDisplay, makeObjectRow, sanitizeControlText } from "./model.js";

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

  it("escapes bidirectional formatting characters in row display names", () => {
    expect(
      makeObjectRow({ key: "prefix/mark\u061ctext", prefix: "prefix/", type: "object" })
        .displayName,
    ).toBe("mark\\u061ctext");
    expect(
      makeObjectRow({
        key: "prefix/invoice\u202etxt.exe",
        prefix: "prefix/",
        type: "object",
      }).displayName,
    ).toBe("invoice\\u202etxt.exe");
    expect(
      makeObjectRow({
        key: "prefix/left\u2066middle\u2069right",
        prefix: "prefix/",
        type: "object",
      }).displayName,
    ).toBe("left\\u2066middle\\u2069right");
    expect(
      makeObjectRow({ key: "prefix/a\u200eb\u200fc\u2028d", prefix: "prefix/", type: "object" })
        .displayName,
    ).toBe("a\\u200eb\\u200fc\\u2028d");
  });

  it("keeps legitimate RTL letters in row display names", () => {
    expect(
      makeObjectRow({ key: "prefix/שלום.txt", prefix: "prefix/", type: "object" }).displayName,
    ).toBe("שלום.txt");
    expect(
      makeObjectRow({ key: "prefix/مرحبا.txt", prefix: "prefix/", type: "object" }).displayName,
    ).toBe("مرحبا.txt");
  });

  it("escapes bidirectional formatting in inspector keys but not preview text", () => {
    expect(escapeKeyForDisplay("folder/invoice\u202etxt.exe")).toBe("folder/invoice\\u202etxt.exe");
    expect(sanitizeControlText("invoice\u202etxt.exe")).toBe("invoice\u202etxt.exe");
  });
});
