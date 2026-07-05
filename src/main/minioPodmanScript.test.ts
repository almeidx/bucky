import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);
const scriptPath = "scripts/minio-podman.sh";
const configPath = "scripts/minio-podman-config.sh";
const minioClientShellPattern = /"\$\{mc_image\}" -eu -c '\n(?<body>[\s\S]*?)\n  '\n\n  cat/u;

function minioClientShell(script: string): string | undefined {
  return script.match(minioClientShellPattern)?.groups?.body;
}

async function minioPodmanScripts(): Promise<string> {
  return `${await readFile(scriptPath, "utf8")}\n${await readFile(configPath, "utf8")}`;
}

describe("MinIO Podman script", () => {
  it("keeps shell syntax valid", async () => {
    await expect(execFileAsync("bash", ["-n", scriptPath])).resolves.toBeDefined();
    await expect(execFileAsync("bash", ["-n", configPath])).resolves.toBeDefined();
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
    const scripts = await minioPodmanScripts();
    const innerShell = minioClientShell(script);

    expect(innerShell).toBeDefined();
    expect(scripts).toContain('if [[ "${command_name}" == "test-tls" ]]; then');
    expect(scripts).toContain('cert_dir="$(mktemp -d -t bucky-minio-certs.XXXXXX)"');
    expect(scripts).toContain("cleanup_cert_dir=1");
    expect(script).toContain('-e "MC_INSECURE=${mc_insecure}"');
    expect(script).toContain('"BUCKY_TEST_S3_CUSTOM_CA_BUNDLE=${cert_dir}/ca.pem"');
    expect(script).toContain('"BUCKY_TEST_S3_SKIP_TLS=1"');
    expect(script).toContain('rm -rf "${cert_dir}"');
    expect(innerShell).toContain('if [ "${MC_INSECURE}" = "1" ]; then');
    expect(innerShell).toContain("set -- --insecure");
  });

  it("bounds MinIO client readiness polling", async () => {
    const script = await readFile(scriptPath, "utf8");
    const scripts = await minioPodmanScripts();
    const innerShell = minioClientShell(script);

    expect(innerShell).toBeDefined();
    expect(scripts).toContain('readiness_attempts="${BUCKY_MINIO_READY_ATTEMPTS:-60}"');
    expect(scripts).toContain("BUCKY_MINIO_READY_ATTEMPTS must be a positive integer.");
    expect(script).toContain('-e "MC_READY_ATTEMPTS=${readiness_attempts}"');
    expect(innerShell).toContain("attempt=1");
    expect(innerShell).toContain('if [ "${attempt}" -ge "${MC_READY_ATTEMPTS}" ]; then');
    expect(innerShell).toContain(
      'echo "MinIO did not become ready after ${MC_READY_ATTEMPTS} attempts." >&2',
    );
    expect(innerShell).toContain("attempt=$((attempt + 1))");
  });

  it("wires a small multipart-copy threshold into integration tests", async () => {
    const script = await minioPodmanScripts();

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
});
