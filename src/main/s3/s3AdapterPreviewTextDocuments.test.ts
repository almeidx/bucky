import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";
import { mockPreviewObject } from "./s3AdapterPreviewTestHarness.js";

describe("S3Adapter preview text document classification", () => {
  beforeEach(() => {
    resetS3AdapterTestHarnessMocks();
  });

  it("previews common textual config and docs files from provider-specific or generic content types", async () => {
    const adapter = await createAdapter();
    mockPreviewObject("application/x-yaml", Buffer.from("enabled: true\n"));
    mockPreviewObject("application/toml", Buffer.from("enabled = true\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("# Release notes\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("export const metadata = {};\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("[default]\nregion = us-east-1\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("APP_ENV=dev\n"));
    mockPreviewObject(undefined, Buffer.from("dist/\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("port=9000\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("feature.enabled=true\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("printf ok\n"));
    mockPreviewObject("application/octet-stream", Buffer.from("select 1;\n"));
    mockPreviewObject(undefined, Buffer.from("all:\n\ttrue\n"));
    mockPreviewObject(undefined, Buffer.from("FROM scratch\n"));
    mockPreviewObject(undefined, Buffer.from("Copyright notice\n"));

    const yaml = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "settings",
    });
    const toml = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "settings",
    });
    const markdown = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "README.md",
    });
    const mdx = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "content/post.mdx",
    });
    const ini = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "profile.ini",
    });
    const envFile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "configs/.env",
    });
    const ignoreFile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: ".gitignore",
    });
    const cfg = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "settings.cfg",
    });
    const properties = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "application.properties",
    });
    const shellScript = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "scripts/bootstrap.sh",
    });
    const sql = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "queries/list.sql",
    });
    const makefile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "Makefile",
    });
    const dockerfile = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "containers/Dockerfile",
    });
    const license = await adapter.preview({
      connectionId: "conn" as ConnectionId,
      bucket: "bucket",
      key: "LICENSE",
    });

    expect(yaml).toEqual(expect.objectContaining({ kind: "text", text: "enabled: true\n" }));
    expect(toml).toEqual(expect.objectContaining({ kind: "text", text: "enabled = true\n" }));
    expect(markdown).toEqual(expect.objectContaining({ kind: "text", text: "# Release notes\n" }));
    expect(mdx).toEqual(
      expect.objectContaining({ kind: "text", text: "export const metadata = {};\n" }),
    );
    expect(ini).toEqual(
      expect.objectContaining({ kind: "text", text: "[default]\nregion = us-east-1\n" }),
    );
    expect(envFile).toEqual(expect.objectContaining({ kind: "text", text: "APP_ENV=dev\n" }));
    expect(ignoreFile).toEqual(expect.objectContaining({ kind: "text", text: "dist/\n" }));
    expect(cfg).toEqual(expect.objectContaining({ kind: "text", text: "port=9000\n" }));
    expect(properties).toEqual(
      expect.objectContaining({ kind: "text", text: "feature.enabled=true\n" }),
    );
    expect(shellScript).toEqual(expect.objectContaining({ kind: "text", text: "printf ok\n" }));
    expect(sql).toEqual(expect.objectContaining({ kind: "text", text: "select 1;\n" }));
    expect(makefile).toEqual(expect.objectContaining({ kind: "text", text: "all:\n\ttrue\n" }));
    expect(dockerfile).toEqual(expect.objectContaining({ kind: "text", text: "FROM scratch\n" }));
    expect(license).toEqual(expect.objectContaining({ kind: "text", text: "Copyright notice\n" }));
  });
});
