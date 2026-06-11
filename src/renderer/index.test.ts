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

  it("keeps the native explorer visual contract stable", async () => {
    const css = await readFile(new URL("./src/styles/app.css", import.meta.url), "utf8");

    expectRuleWithDeclarations(css, ".app-shell", [
      "grid-template-columns: 304px minmax(0, 1fr);",
      "padding: 12px;",
    ]);
    expectRuleWithDeclarations(css, ".workspace", [
      "grid-template-rows: auto auto minmax(0, 1fr) 38px;",
    ]);
    expectRuleWithDeclarations(css, ".content-grid", [
      "grid-template-columns: minmax(0, 1fr) 374px;",
    ]);
    expectRuleWithDeclarations(css, ".bucket-filter", ["width: min(320px, 28vw);"]);
    expectRuleWithDeclarations(css, "table", ["table-layout: fixed;"]);
    expectRuleWithDeclarations(css, "td", [
      "height: 38px;",
      "overflow: hidden;",
      "text-overflow: ellipsis;",
      "white-space: nowrap;",
    ]);
    expectRuleWithDeclarations(css, ".icon-button", ["width: 34px;", "height: 34px;"]);
    expectRuleWithDeclarations(css, ".statusbar", ["height: 30px;"]);
    expectRuleWithDeclarations(css, ".inspector-actions button:first-child", [
      "border-color: #0b65c2;",
      "color: #ffffff;",
      "background: #0b65c2;",
    ]);
    expect(css).not.toMatch(/(?:linear|radial)-gradient|\.orb\b|bokeh/iu);
  });
});

function expectRuleWithDeclarations(css: string, selector: string, declarations: string[]): void {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const bodies = Array.from(
    css.matchAll(new RegExp(`(?:^|\\n)${escapedSelector}\\s*\\{([\\s\\S]*?)\\}`, "gu")),
    (match) => match[1] ?? "",
  );

  expect(
    bodies.some((body) => declarations.every((declaration) => body.includes(declaration))),
  ).toBe(true);
}
