import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { OperationId, OperationReport } from "../../shared/types.js";
import { OperationReportArchive } from "../reports/operationReportArchive.js";
import { setupCoreDelegationHarness } from "./ipcCoreDelegationTestHarness.js";
import { electronMock, getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

const roots: string[] = [];
const originalPath = process.env.PATH;
beforeEach(() => {
  resetIpcTestHarnessMocks();
  process.env.PATH = "";
});
afterEach(async () => {
  process.env.PATH = originalPath;
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "bucky-report-export-"));
  roots.push(root);
  const harness = await setupCoreDelegationHarness();
  const archive = new OperationReportArchive(join(root, "archive"));
  const report: OperationReport = {
    id: "op-export" as OperationId,
    kind: "download",
    status: "succeeded",
    summary: "Download finished",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    itemCount: 2_000,
    succeeded: 2_000,
    canceled: 0,
    failed: 0,
    details: [],
    detailsArchived: true,
  };
  for (let index = 0; index < report.itemCount; index += 1) {
    const detail = {
      key: `key-${index}`,
      status: "succeeded" as const,
      message: "X-Amz-Signature=secret",
    };
    archive.append(report.id, detail);
    if (index < 20) report.details.push(detail);
  }
  Object.assign(harness.context.queue, { reports: [report] });
  harness.context.queue.reportDetails = (id) => archive.details(id);
  const destination = join(root, "export.json");
  electronMock.dialog.showSaveDialog
    .mockReset()
    .mockResolvedValue({ canceled: false, filePath: destination });
  return { root, destination, harness, report, archive };
}

describe("operation report export", () => {
  it("exports every archived result with full counters and redacts sensitive text", async () => {
    const { destination, harness } = await fixture();
    await harness.call("operation:export-report", "op-export");
    const contents = await readFile(destination, "utf8");
    const result = JSON.parse(contents) as OperationReport;
    expect(result.details).toHaveLength(2_000);
    expect(result.details.at(-1)?.key).toBe("key-1999");
    expect(result.succeeded).toBe(2_000);
    expect(result.detailsArchived).toBeUndefined();
    expect(contents).not.toContain("=secret");
  });

  it("exports restored archive previews after the live queue has discarded the report", async () => {
    const { destination, harness, report } = await fixture();
    harness.context.queue.reports.length = 0;
    harness.context.stateStore.snapshot.recentReports.push(report);
    await harness.call("operation:export-report", report.id);
    expect(
      (JSON.parse(await readFile(destination, "utf8")) as OperationReport).details,
    ).toHaveLength(2_000);
  });

  it("rejects truncated archives without replacing an existing export", async () => {
    const { root, destination, harness, report } = await fixture();
    const [file] = await readdir(join(root, "archive"));
    await writeFile(join(root, "archive", file!), `${JSON.stringify(report.details[0])}\n`);
    await writeFile(destination, "Previous export");
    await expect(harness.call("operation:export-report", report.id)).rejects.toThrow("incomplete");
    expect(await readFile(destination, "utf8")).toBe("Previous export");
    expect((await readdir(root)).filter((name) => name.endsWith(".tmp"))).toHaveLength(0);
  });

  it("rejects active, unavailable, and unauthorized report exports before opening the dialog", async () => {
    const { harness, report } = await fixture();
    await expect(
      getIpcHandler("operation:export-report")({ sender: {} }, report.id),
    ).rejects.toThrow("main window");
    await expect(harness.call("operation:export-report", "missing")).rejects.toThrow(
      "no longer retained",
    );
    report.status = "running";
    await expect(harness.call("operation:export-report", report.id)).rejects.toThrow("finish");
    expect(electronMock.dialog.showSaveDialog).not.toHaveBeenCalled();
  });

  it("closes an export canceled in the native save dialog without writing a file", async () => {
    const { destination, harness, report } = await fixture();
    electronMock.dialog.showSaveDialog.mockReset().mockResolvedValue({ canceled: true });
    await harness.call("operation:export-report", report.id);
    await expect(readFile(destination)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
