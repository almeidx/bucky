import { chmod, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const fsMock = vi.hoisted(() => ({
  readdirFailPaths: new Set<string>(),
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return {
    ...actual,
    readdir: vi.fn<(...args: unknown[]) => Promise<unknown>>(async (...args: unknown[]) => {
      const [path] = args;
      if (typeof path === "string" && fsMock.readdirFailPaths.has(path)) {
        throw Object.assign(new Error("log directory scan failed"), { code: "EACCES" });
      }
      return Reflect.apply(actual.readdir, actual, args) as Promise<unknown>;
    }),
  };
});

import { Logger } from "./logger.js";
import { makeLoggerPaths } from "./loggerTestHarness.js";

describe("Logger rotation scan fallback", () => {
  it("keeps logging when rotated-log cleanup cannot scan the log directory", async () => {
    const { root, paths } = await makeLoggerPaths("bucky-logger-rotation-");
    fsMock.readdirFailPaths.add(root);
    try {
      await writeFile(join(root, "bucky.log"), "current".repeat(350_000));
      await chmod(join(root, "bucky.log"), 0o644);
      const logger = new Logger(paths);

      await logger.warn("after failed rotation scan");

      expect(await readFile(join(root, "bucky.1.log"), "utf8")).toContain("current");
      expect(await readFile(join(root, "bucky.log"), "utf8")).toContain(
        "after failed rotation scan",
      );
    } finally {
      fsMock.readdirFailPaths.delete(root);
      await rm(root, { recursive: true, force: true });
    }
  });
});
