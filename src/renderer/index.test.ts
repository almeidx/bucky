import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("renderer shell document", () => {
  it("defines a restrictive content security policy", async () => {
    const html = await readFile(new URL("./index.html", import.meta.url), "utf8");

    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain("default-src 'self'");
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("img-src 'self' data:");
    expect(html).toContain("font-src 'self'");
    expect(html).toContain("object-src 'none'");
    expect(html).toContain("frame-src 'none'");
    expect(html).toContain("child-src 'none'");
    expect(html).toContain("worker-src 'none'");
    expect(html).toContain("media-src 'none'");
    expect(html).toContain("base-uri 'none'");
    expect(html).toContain("form-action 'none'");
    expect(html).toContain("manifest-src 'self'");
  });

  it("uses only defined stylesheet custom properties", async () => {
    const css = await readFile(new URL("./src/styles/app.css", import.meta.url), "utf8");
    const definitions = new Set(
      Array.from(css.matchAll(/--([a-zA-Z0-9_-]+)\s*:/gu), (match) => match[1]),
    );
    const used = Array.from(
      css.matchAll(/var\(--([a-zA-Z0-9_-]+)(?:,[^)]+)?\)/gu),
      (match) => match[1],
    );

    expect([...new Set(used.filter((name) => !definitions.has(name)))].sort()).toEqual([]);
  });
});
