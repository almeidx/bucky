import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = "scripts/minio-podman.sh";
const minioClientShellPattern = /"\$\{mc_image\}" -eu -c '\n(?<body>[\s\S]*?)\n  '\n\n  cat/u;

function minioClientShell(script: string): string | undefined {
  return script.match(minioClientShellPattern)?.groups?.body;
}

describe("MinIO Podman script", () => {
  it("keeps shell syntax valid", async () => {
    await expect(execFileAsync("bash", ["-n", scriptPath])).resolves.toBeDefined();
  });

  it("exposes HTTP and TLS lifecycle commands through package scripts", async () => {
    const packageJson = JSON.parse(await readFile("package.json", "utf8")) as {
      scripts?: Record<string, string>;
    };

    expect(packageJson.scripts).toMatchObject({
      "minio:up": "scripts/minio-podman.sh up",
      "minio:down": "scripts/minio-podman.sh down",
      "minio:up:tls": "BUCKY_MINIO_TLS=1 scripts/minio-podman.sh up",
      "minio:down:tls": "BUCKY_MINIO_TLS=1 scripts/minio-podman.sh down",
      "test:minio": "scripts/minio-podman.sh test",
      "test:minio:tls": "scripts/minio-podman.sh test-tls",
    });
  });

  it("passes MinIO client credentials through environment variables", async () => {
    const script = await readFile(scriptPath, "utf8");
    const innerShell = minioClientShell(script);

    expect(innerShell).toBeDefined();
    expect(script).toContain('-e "MC_ACCESS_KEY=${access_key}"');
    expect(script).toContain('-e "MC_SECRET_KEY=${secret_key}"');
    expect(script).toContain('-e "MC_BUCKET=${bucket}"');
    expect(innerShell).toContain('"${MC_ACCESS_KEY}"');
    expect(innerShell).toContain('"${MC_SECRET_KEY}"');
    expect(innerShell).toContain('"local/${MC_BUCKET}"');
    expect(innerShell).not.toMatch(/\$\{(?:access_key|secret_key|bucket|scheme)\}/u);
  });

  it("seeds an empty MinIO bucket with browsable generic fixtures", async () => {
    const script = await readFile(scriptPath, "utf8");
    const innerShell = minioClientShell(script);

    expect(innerShell).toBeDefined();
    expect(innerShell).toContain('mc "$@" ls --recursive "local/${MC_BUCKET}"');
    expect(innerShell).toContain(
      'mkdir -p "${seed_dir}/configs" "${seed_dir}/database" "${seed_dir}/volumes"',
    );
    expect(innerShell).toContain('"bucket=generic-backups"');
    expect(innerShell).toContain('"region=us-east-1"');
    expect(innerShell).toContain('"${seed_dir}/database/snapshot.csv"');
    expect(innerShell).toContain('"created_at,kind"');
    expect(innerShell).toContain('"2026-06-06T00:00:00Z,snapshot"');
    expect(innerShell).toContain('"${seed_dir}/volumes/index.csv"');
    expect(innerShell).toContain('"volume_id,size_bytes"');
    expect(innerShell).toContain('"vol-001,1024"');
    expect(innerShell).toContain('"${seed_dir}/README.md"');
    expect(innerShell).toContain('"${seed_dir}/manifest.json"');
    expect(innerShell).toContain('"  \\"version\\": 1"');
    expect(innerShell).toContain('mc "$@" cp --recursive "${seed_dir}/" "local/${MC_BUCKET}/"');
  });

  it("wires TLS test settings through the integration environment", async () => {
    const script = await readFile(scriptPath, "utf8");
    const innerShell = minioClientShell(script);

    expect(innerShell).toBeDefined();
    expect(script).toContain('if [[ "${command_name}" == "test-tls" ]]; then');
    expect(script).toContain('cert_dir="$(mktemp -d -t bucky-minio-certs.XXXXXX)"');
    expect(script).toContain("cleanup_cert_dir=1");
    expect(script).toContain('-e "MC_INSECURE=${mc_insecure}"');
    expect(script).toContain('"BUCKY_TEST_S3_CUSTOM_CA_BUNDLE=${cert_dir}/ca.pem"');
    expect(script).toContain('"BUCKY_TEST_S3_SKIP_TLS=1"');
    expect(script).toContain('rm -rf "${cert_dir}"');
    expect(innerShell).toContain('if [ "${MC_INSECURE}" = "1" ]; then');
    expect(innerShell).toContain("set -- --insecure");
  });

  it("bounds MinIO client readiness polling", async () => {
    const script = await readFile(scriptPath, "utf8");
    const innerShell = minioClientShell(script);

    expect(innerShell).toBeDefined();
    expect(script).toContain('readiness_attempts="${BUCKY_MINIO_READY_ATTEMPTS:-60}"');
    expect(script).toContain("BUCKY_MINIO_READY_ATTEMPTS must be a positive integer.");
    expect(script).toContain('-e "MC_READY_ATTEMPTS=${readiness_attempts}"');
    expect(innerShell).toContain("attempt=1");
    expect(innerShell).toContain('if [ "${attempt}" -ge "${MC_READY_ATTEMPTS}" ]; then');
    expect(innerShell).toContain(
      'echo "MinIO did not become ready after ${MC_READY_ATTEMPTS} attempts." >&2',
    );
    expect(innerShell).toContain("attempt=$((attempt + 1))");
  });

  it("wires a small multipart-copy threshold into integration tests", async () => {
    const script = await readFile(scriptPath, "utf8");

    expect(script).toContain(
      'multipart_copy_threshold="${BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES:-1}"',
    );
    expect(script).toContain(
      "BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES must be a positive integer.",
    );
    expect(script).toContain(
      "export BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES=${multipart_copy_threshold}",
    );
    expect(script).toContain(
      '"BUCKY_TEST_S3_MULTIPART_COPY_THRESHOLD_BYTES=${multipart_copy_threshold}"',
    );
  });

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
