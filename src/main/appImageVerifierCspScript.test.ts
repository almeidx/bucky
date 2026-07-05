import { describe, expect, it } from "vitest";
import { loadRendererViteConfig, loadVerifier } from "./appImageVerifierScriptTestHarness.js";

describe("AppImage verifier renderer CSP", () => {
  it("accepts the packaged renderer CSP used by the app shell", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireRendererSecurityPolicy(
      [
        "<!doctype html>",
        '<meta http-equiv="Content-Security-Policy" content="',
        "default-src 'self'; ",
        "script-src 'self'; ",
        "style-src 'self' 'unsafe-inline'; ",
        "img-src 'self' data:; ",
        "font-src 'self'; ",
        "connect-src 'self'; ",
        "object-src 'none'; ",
        "frame-src 'none'; ",
        "child-src 'none'; ",
        "worker-src 'none'; ",
        "media-src 'none'; ",
        "base-uri 'none'; ",
        "form-action 'none'; ",
        "manifest-src 'self'",
        '">',
      ].join(""),
      "renderer",
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("reports missing and unsafe packaged renderer CSP directives", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireRendererSecurityPolicy(
      [
        '<meta http-equiv="Content-Security-Policy" content="',
        "default-src 'self'; ",
        "script-src 'self' 'unsafe-inline'; ",
        "img-src 'self'; ",
        "object-src 'none'",
        '">',
      ].join(""),
      "renderer",
      failures,
    );

    expect(failures).toEqual([
      "renderer CSP is missing directive: style-src 'self' 'unsafe-inline'",
      "renderer CSP is missing directive: img-src 'self' data:",
      "renderer CSP is missing directive: font-src 'self'",
      "renderer CSP is missing directive: connect-src 'self'",
      "renderer CSP is missing directive: frame-src 'none'",
      "renderer CSP is missing directive: child-src 'none'",
      "renderer CSP is missing directive: worker-src 'none'",
      "renderer CSP is missing directive: media-src 'none'",
      "renderer CSP is missing directive: base-uri 'none'",
      "renderer CSP is missing directive: form-action 'none'",
      "renderer CSP is missing directive: manifest-src 'self'",
      "renderer CSP allows unsafe script execution",
    ]);

    const noCspFailures: string[] = [];
    verifier.requireRendererSecurityPolicy("<!doctype html>", "renderer", noCspFailures);

    expect(noCspFailures).toEqual(["renderer is missing a Content-Security-Policy meta tag"]);
  });

  it("rejects packaged renderer CSPs that allow the local dev server", async () => {
    const verifier = await loadVerifier();

    for (const devEndpoint of ["ws://127.0.0.1:5173", "wss://[::1]"]) {
      const failures: string[] = [];

      verifier.requireRendererSecurityPolicy(
        [
          '<meta http-equiv="Content-Security-Policy" content="',
          "default-src 'self'; ",
          "script-src 'self'; ",
          "style-src 'self' 'unsafe-inline'; ",
          "img-src 'self' data:; ",
          "font-src 'self'; ",
          `connect-src 'self' ${devEndpoint}; `,
          "object-src 'none'; ",
          "frame-src 'none'; ",
          "child-src 'none'; ",
          "worker-src 'none'; ",
          "media-src 'none'; ",
          "base-uri 'none'; ",
          "form-action 'none'; ",
          "manifest-src 'self'",
          '">',
        ].join(""),
        "packaged renderer",
        failures,
      );

      expect(failures).toEqual(["packaged renderer CSP allows local dev-server connections"]);
    }
  });

  it("strips the dev-server CSP connection from production renderer builds", async () => {
    const viteConfig = await loadRendererViteConfig();
    const plugin = viteConfig.packagedRendererCspPlugin();
    const transform = plugin.transformIndexHtml;

    expect(plugin.apply).toBe("build");
    expect(typeof transform).toBe("function");
    const html = [
      '<meta http-equiv="Content-Security-Policy" content="',
      "default-src 'self'; ",
      "connect-src 'self' ws://127.0.0.1:5173; ",
      "object-src 'none'",
      '">',
    ].join("");
    const transformed = await (transform as (html: string) => string | Promise<string>)(html);

    expect(transformed).toContain("connect-src 'self';");
    expect(transformed).not.toContain("ws://127.0.0.1:5173");
  });
});
