import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { APP_ID, APP_NAME, APP_VERSION } from "./constants.js";

describe("shared constants", () => {
  it("matches package app metadata", async () => {
    const packageJson = JSON.parse(
      await readFile(new URL("../../package.json", import.meta.url), "utf8"),
    ) as { build?: { appId?: unknown; productName?: unknown }; version?: unknown };

    expect(APP_ID).toBe(packageJson.build?.appId);
    expect(APP_NAME).toBe(packageJson.build?.productName);
    expect(APP_VERSION).toBe(packageJson.version);
  });
});
