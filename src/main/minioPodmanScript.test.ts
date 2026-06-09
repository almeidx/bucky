import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = "scripts/minio-podman.sh";

describe("MinIO Podman script", () => {
  it("keeps shell syntax valid", async () => {
    await expect(execFileAsync("bash", ["-n", scriptPath])).resolves.toBeDefined();
  });

  it("passes MinIO client credentials through environment variables", async () => {
    const script = await readFile(scriptPath, "utf8");
    const innerShell = script.match(/"\$\{mc_image\}" -eu -c '\n(?<body>[\s\S]*?)\n  '\n\n  cat/u)
      ?.groups?.body;

    expect(innerShell).toBeDefined();
    expect(script).toContain('-e "MC_ACCESS_KEY=${access_key}"');
    expect(script).toContain('-e "MC_SECRET_KEY=${secret_key}"');
    expect(script).toContain('-e "MC_BUCKET=${bucket}"');
    expect(innerShell).toContain('"${MC_ACCESS_KEY}"');
    expect(innerShell).toContain('"${MC_SECRET_KEY}"');
    expect(innerShell).toContain('"local/${MC_BUCKET}"');
    expect(innerShell).not.toMatch(/\$\{(?:access_key|secret_key|bucket|scheme)\}/u);
  });
});
