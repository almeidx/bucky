import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { OperationId, OperationReport } from "../../shared/types.js";
import { OperationReportArchive } from "./operationReportArchive.js";

describe("operation report archive", () => {
  const directories: string[] = [];
  afterEach(async () => {
    await Promise.all(
      directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
    );
  });

  async function fixture() {
    const directory = await mkdtemp(join(tmpdir(), "bucky-report-archive-test-"));
    directories.push(directory);
    return { directory, archive: new OperationReportArchive(directory) };
  }

  it("streams all 10,000 details in order across restart with private sanitized storage", async () => {
    const { archive, directory } = await fixture();
    const id = "../untrusted/report" as OperationId;
    for (let index = 0; index < 10_000; index += 1) {
      archive.append(id, {
        key: `object-${index}`,
        status: "succeeded",
        message: "X-Amz-Signature=secret",
      });
    }
    const files = await readdir(directory);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^[a-f0-9]{64}\.jsonl$/u);
    expect((await stat(join(directory, files[0]!))).mode & 0o777).toBe(0o600);
    expect(await readFile(join(directory, files[0]!), "utf8")).not.toContain("=secret");
    const restored = new OperationReportArchive(directory);
    let received = 0;
    for await (const detail of restored.details(id)) {
      expect(detail.key).toBe(`object-${received}`);
      expect(detail.message).toBe("X-Amz-Signature=[REDACTED]");
      received += 1;
    }
    expect(received).toBe(10_000);
  });

  it("migrates legacy inline details idempotently before preview persistence", async () => {
    const { archive } = await fixture();
    const report: OperationReport = {
      id: "legacy" as OperationId,
      kind: "upload",
      status: "succeeded",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      summary: "Done",
      itemCount: 100,
      succeeded: 100,
      failed: 0,
      canceled: 0,
      details: Array.from({ length: 100 }, (_, index) => ({
        key: String(index),
        status: "succeeded",
        message: "Done",
      })),
    };
    const [preview] = archive.compactLegacyReports([report]);
    expect(preview?.details).toHaveLength(20);
    expect(preview?.detailsArchived).toBe(true);
    // Simulate a crash after archive replacement but before state.json is updated.
    archive.compactLegacyReports([report]);
    let count = 0;
    for await (const detail of archive.details(report.id)) expect(detail.key).toBe(String(count++));
    expect(count).toBe(100);
    expect(archive.compactLegacyReports([preview!])[0]).toBe(preview);
  });

  it("keeps an open export readable after history retention removes its archive", async () => {
    const { archive } = await fixture();
    const id = "op_export" as OperationId;
    for (let index = 0; index < 100; index += 1) {
      archive.append(id, { key: `object-${index}`, status: "succeeded", message: "Done." });
    }
    const details = archive.details(id);
    expect((await details.next()).value).toMatchObject({ key: "object-0" });
    archive.remove(id);
    let received = 1;
    for await (const _detail of details) received += 1;
    expect(received).toBe(100);
  });

  it("reports a missing or corrupt archive instead of silently exporting incomplete details", async () => {
    const { archive, directory } = await fixture();
    const id = "op_missing" as OperationId;
    await expect(archive.details(id).next()).rejects.toMatchObject({ code: "ENOENT" });
    archive.append(id, { key: "object", status: "succeeded", message: "Done." });
    const [file] = await readdir(directory);
    await writeFile(join(directory, file!), "{broken\n");
    await expect(archive.details(id).next()).rejects.toThrow(SyntaxError);
    archive.remove(id);
    archive.remove(id);
    expect(await readdir(directory)).toEqual([]);
  });
});
