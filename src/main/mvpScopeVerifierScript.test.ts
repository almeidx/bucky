import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

type VerifierModule = {
  inspectPackageMetadata(packageMetadata: unknown, failures: string[]): void;
  inspectProductionSource(path: string, content: string, failures: string[]): void;
  verifyMvpScope(root?: string): Promise<{ inspectedFiles: number }>;
};

describe("MVP scope verifier script", () => {
  it("accepts metadata and production source with multipart copy internals", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        dependencies: {
          "@aws-sdk/client-s3": "^3.0.0",
          react: "^19.0.0",
        },
      },
      failures,
    );
    verifier.inspectProductionSource(
      "src/main/s3Adapter.ts",
      [
        "new CreateMultipartUploadCommand({ Bucket, Key });",
        "new UploadPartCopyCommand({ UploadId, CopySource });",
        "new CompleteMultipartUploadCommand({ UploadId });",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("reports direct upload dependencies", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        dependencies: {
          "@aws-sdk/lib-storage": "^3.0.0",
          "@uppy/core": "^5.0.0",
        },
        devDependencies: {
          uppy: "^3.0.0",
        },
        optionalDependencies: {
          dropzone: "^6.0.0",
        },
      },
      failures,
    );

    expect(failures).toEqual([
      "dependencies.@aws-sdk/lib-storage is blocked: direct object upload helper SDK",
      "dependencies.@uppy/core is blocked: browser upload UI/runtime",
      "devDependencies.uppy is blocked: browser upload UI/runtime",
      "optionalDependencies.dropzone is blocked: browser upload UI/runtime",
    ]);
  });

  it("reports direct upload production source paths", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectProductionSource(
      "src/preload/api.ts",
      [
        "export interface UploadRequest { key: string }",
        "type OperationKind = 'download' | 'upload';",
        "function startUpload(input: UploadRequest) { return ipc.invoke('object:upload', input); }",
        "new PutObjectCommand({ Bucket, Key, Body });",
        "const label = 'Choose files to upload';",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      "src/preload/api.ts is blocked: direct object upload command",
      "src/preload/api.ts is blocked: upload operation kind",
      "src/preload/api.ts is blocked: upload start API",
      "src/preload/api.ts is blocked: upload request/result model",
      "src/preload/api.ts is blocked: upload IPC channel",
      "src/preload/api.ts is blocked: user-facing upload UI",
    ]);
  });

  it("reports common user-facing upload labels before UI paths ship", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        'const primary = "Upload files";',
        "const dropCopy = `Drop files here`;",
        '<button aria-label="Upload folder">Upload folder</button>',
        "<button>Upload object</button>",
        'const picker = "Select local folder to upload";',
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual(["src/renderer/src/App.tsx is blocked: user-facing upload UI"]);
  });

  it("reports folder marker creation APIs and UI while allowing marker display labels", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      ['const typeLabel = "Folder marker";', "<span>Folder markers</span>"].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "export interface FolderMarkerRequest { key: string }",
        "function createFolderMarker(input: FolderMarkerRequest) {",
        "  return ipc.invoke('folder-marker:create', input);",
        "}",
        'const label = "New folder";',
        '<button aria-label="Create folder marker">Create folder</button>',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: folder marker creation API",
      "src/renderer/src/App.tsx is blocked: folder marker creation IPC channel",
      "src/renderer/src/App.tsx is blocked: folder marker creation UI",
    ]);
  });

  it("scans production source while ignoring tests", async () => {
    const verifier = await loadVerifier();
    const root = await mkdtemp(join(tmpdir(), "bucky-mvp-scope-verifier-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: {
            "@aws-sdk/client-s3": "^3.0.0",
          },
        }),
      );
      await writeNestedFile(
        join(root, "src/shared/types.ts"),
        "export type OperationKind = 'download';",
      );
      await writeNestedFile(
        join(root, "src/shared/types.test.ts"),
        "export type OperationKind = 'download' | 'upload';",
      );

      await expect(verifier.verifyMvpScope(root)).resolves.toEqual({ inspectedFiles: 1 });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails when nested production source introduces upload APIs", async () => {
    const verifier = await loadVerifier();
    const root = await mkdtemp(join(tmpdir(), "bucky-mvp-scope-verifier-fail-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: {
            "@aws-sdk/client-s3": "^3.0.0",
          },
        }),
      );
      await writeNestedFile(join(root, "src/renderer/src/upload/actions.ts"), "startUpload();");
      await writeNestedFile(join(root, "src/renderer/src/notes.md"), "Upload docs only");

      await expect(verifier.verifyMvpScope(root)).rejects.toThrow(
        "src/renderer/src/upload/actions.ts is blocked: upload start API",
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

async function writeNestedFile(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}

async function loadVerifier(): Promise<VerifierModule> {
  return (await import(
    new URL("../../scripts/verify-mvp-scope.mjs", import.meta.url).href
  )) as VerifierModule;
}
