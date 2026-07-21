import { describe, expect, it } from "vitest";
import { loadVerifier } from "./appImageVerifierScriptTestHarness.js";

describe("AppImage verifier script", () => {
  it("requires runtime modules that the packaged main process loads", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    expect(verifier.requiredAsarEntries).toContain(
      "/node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
    );

    verifier.requireAsarEntries(
      [
        "/dist/main/index.js",
        "/dist/preload/index.cjs",
        "/dist/renderer/index.html",
        "/node_modules/keytar/build/Release/keytar.node",
        "/package.json",
        "/LICENSE",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      "packaged app.asar is missing /node_modules/@aws/lambda-invoke-store/dist-cjs/invoke-store.js",
    ]);
  });

  it("validates AppImage runtime metadata command output", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.requireAppImageRuntimeMetadata("Version: effcebc\n", "188392\n", "AppImage", failures);

    expect(failures).toEqual([]);

    verifier.requireAppImageRuntimeMetadata("not-version\n", "0\n", "AppImage", failures);

    expect(failures).toEqual([
      "AppImage runtime did not report an AppImageKit version",
      "AppImage runtime did not report a valid filesystem offset",
    ]);

    const blankOffsetFailures: string[] = [];
    verifier.requireAppImageRuntimeMetadata(
      "Version: effcebc\n",
      " \n",
      "AppImage",
      blankOffsetFailures,
    );

    expect(blankOffsetFailures).toEqual([
      "AppImage runtime did not report a valid filesystem offset",
    ]);
  });
});
