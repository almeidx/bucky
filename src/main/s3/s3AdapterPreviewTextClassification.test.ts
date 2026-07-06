import { beforeEach, describe, expect, it } from "vitest";
import { createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";
import type { ConnectionId } from "../../shared/types.js";

describe("S3Adapter preview text classification", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("classifies JSON, CSV, and log previews by content type or key extension", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("text/plain", Buffer.from('{"ok":true}'));
    mockPreviewObject("application/octet-stream", Buffer.from("a,b\n1,2\n"));
    mockPreviewObject("application/problem+json", Buffer.from('{"title":"blocked"}'));
    mockPreviewObject("text/csv; charset=utf-8", Buffer.from("name,value\nok,true\n"));
    mockPreviewObject("text/plain", Buffer.from("2026-06-06 ok"));
    mockPreviewObject("APPLICATION/X-LOG", Buffer.from("upper type"));

    const json = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "report.json",
    });
    const csv = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "report.csv",
    });
    const jsonByContentType = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "problem",
    });
    const csvByContentType = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "spreadsheet",
    });
    const logByExtension = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "events.log",
    });
    const logByContentType = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "events.txt",
    });

    expect(json.kind).toBe("json");
    expect(csv.kind).toBe("csv");
    expect(jsonByContentType.kind).toBe("json");
    expect(csvByContentType.kind).toBe("csv");
    expect(logByExtension.kind).toBe("log");
    expect(logByContentType.kind).toBe("log");
  });

  it("previews XML and script-like provider content types as text", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("application/xml", Buffer.from("<root />\n"));
    mockPreviewObject("application/typescript", Buffer.from("export const ok = true;\n"));
    mockPreviewObject("application/javascript", Buffer.from("console.log('ok');\n"));
    mockPreviewObject("application/x-sh", Buffer.from("printf ok\n"));
    mockPreviewObject("application/sql", Buffer.from("select 1;\n"));

    const xml = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "document",
    });
    const typescript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "script",
    });
    const javascript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "browser-code",
    });
    const shellScript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "script",
    });
    const sql = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "query",
    });

    expect(xml).toEqual(expect.objectContaining({ kind: "text", text: "<root />\n" }));
    expect(typescript).toEqual(
      expect.objectContaining({ kind: "text", text: "export const ok = true;\n" }),
    );
    expect(javascript).toEqual(
      expect.objectContaining({ kind: "text", text: "console.log('ok');\n" }),
    );
    expect(shellScript).toEqual(expect.objectContaining({ kind: "text", text: "printf ok\n" }));
    expect(sql).toEqual(expect.objectContaining({ kind: "text", text: "select 1;\n" }));
  });
});
