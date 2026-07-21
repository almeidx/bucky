import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = "scripts/electron-e2e.sh";

describe("Electron E2E script", () => {
  it("keeps shell syntax valid", async () => {
    await expect(execFileAsync("bash", ["-n", scriptPath])).resolves.toBeDefined();
  });
});
