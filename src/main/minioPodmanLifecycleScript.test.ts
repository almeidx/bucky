import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = "scripts/minio-podman.sh";

describe("MinIO Podman lifecycle script", () => {
  it("keeps up in the foreground and cleans up when the foreground session exits", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-minio-up-"));
    const binDir = join(root, "bin");
    const podmanLog = join(root, "podman.log");
    const pathWithPodmanStub = `${binDir}:${process.env.PATH ?? ""}`;
    try {
      await mkdir(binDir);
      const podmanPath = join(binDir, "podman");
      await writeFile(
        podmanPath,
        [
          "#!/bin/sh",
          'printf "%s\\n" "$*" >> "$PODMAN_LOG"',
          'if [ "$1" = "container" ] && [ "$2" = "exists" ]; then exit 1; fi',
          'if [ "$1" = "logs" ]; then exit 0; fi',
          "exit 0",
          "",
        ].join("\n"),
      );
      await chmod(podmanPath, 0o755);

      const result = await execFileAsync("bash", [scriptPath, "up"], {
        env: {
          ...process.env,
          PATH: pathWithPodmanStub,
          PODMAN_LOG: podmanLog,
        },
      });

      expect(result.stdout).toContain(
        "MinIO is running. Press Ctrl-C to stop and remove the container.",
      );
      const log = await readFile(podmanLog, "utf8");
      expect(log).toContain("container exists bucky-test-minio\n");
      expect(log).toContain("run -d --name bucky-test-minio");
      expect(log).toContain("run --rm --network container:bucky-test-minio");
      expect(log).toContain("logs -f bucky-test-minio\n");
      expect(log.trimEnd()).toMatch(/rm -f bucky-test-minio$/u);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("wires signal cleanup for foreground MinIO sessions", async () => {
    const script = await readFile(scriptPath, "utf8");

    expect(script).toContain("cleanup_foreground_session()");
    expect(script).toContain("trap cleanup_foreground_session EXIT INT TERM");
    expect(script).toContain('podman logs -f "${container}" &');
    expect(script).toContain('kill "${foreground_log_pid}"');
    expect(script).toContain("stop_minio");
  });

  it("cleans generated TLS cert directories on down without touching custom cert dirs", async () => {
    const root = await mkdtemp(join(tmpdir(), "bucky-minio-down-"));
    const binDir = join(root, "bin");
    const runtimeDir = join(root, "runtime");
    const generatedCertDir = join(runtimeDir, "bucky-test-minio-tls-certs");
    const customCertDir = join(root, "custom-certs");
    const podmanLog = join(root, "podman.log");
    const pathWithPodmanStub = `${binDir}:${process.env.PATH ?? ""}`;
    try {
      await mkdir(binDir);
      await mkdir(generatedCertDir, { recursive: true });
      await mkdir(customCertDir);
      await writeFile(join(generatedCertDir, "ca.pem"), "generated");
      await writeFile(join(customCertDir, "ca.pem"), "custom");
      const podmanPath = join(binDir, "podman");
      await writeFile(podmanPath, '#!/bin/sh\nprintf "%s\\n" "$*" >> "$PODMAN_LOG"\nexit 0\n');
      await chmod(podmanPath, 0o755);

      await execFileAsync("bash", [scriptPath, "down"], {
        env: {
          ...process.env,
          PATH: pathWithPodmanStub,
          PODMAN_LOG: podmanLog,
          BUCKY_MINIO_TLS: "1",
          XDG_RUNTIME_DIR: runtimeDir,
        },
      });

      await expect(stat(generatedCertDir)).rejects.toMatchObject({ code: "ENOENT" });

      await execFileAsync("bash", [scriptPath, "down"], {
        env: {
          ...process.env,
          PATH: pathWithPodmanStub,
          PODMAN_LOG: podmanLog,
          BUCKY_MINIO_TLS: "1",
          XDG_RUNTIME_DIR: runtimeDir,
          BUCKY_MINIO_CERT_DIR: customCertDir,
        },
      });

      await expect(stat(customCertDir)).resolves.toBeDefined();
      await expect(readFile(podmanLog, "utf8")).resolves.toBe(
        "rm -f bucky-test-minio-tls\nrm -f bucky-test-minio-tls\n",
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});
