import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

type VerifierModule = {
  inspectPackageMetadata(packageMetadata: unknown, failures: string[]): void;
  inspectProductionSource(path: string, content: string, failures: string[]): void;
  inspectWorkflowRequirements(
    workflows: Array<{ path: string; content: string }>,
    failures: string[],
  ): void;
  inspectWorkflowSource(path: string, content: string, failures: string[]): void;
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

  it("reports upload helper and browser upload runtime dependencies", async () => {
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

  it("reports post-MVP package surfaces", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        dependencies: {
          "@azure/storage-blob": "^12.0.0",
          "@google-cloud/storage": "^8.0.0",
          "pdfjs-dist": "^5.0.0",
          "hls.js": "^1.0.0",
        },
        devDependencies: {
          "electron-updater": "^6.0.0",
        },
        optionalDependencies: {
          "video.js": "^8.0.0",
        },
      },
      failures,
    );

    expect(failures).toEqual([
      "dependencies.@azure/storage-blob is blocked: non-S3 object store SDK",
      "dependencies.@google-cloud/storage is blocked: non-S3 object store SDK",
      "dependencies.pdfjs-dist is blocked: PDF preview runtime",
      "dependencies.hls.js is blocked: video preview runtime",
      "devDependencies.electron-updater is blocked: self-update runtime",
      "optionalDependencies.video.js is blocked: video preview runtime",
    ]);
  });

  it("reports post-MVP package artifact targets while allowing AppImage packaging", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        scripts: {
          "package:appimage": "pnpm run build && pnpm run package:appimage:prepared",
          "package:appimage:prepared": "electron-builder --linux AppImage --publish never",
        },
        build: {
          linux: {
            target: [
              "AppImage",
              {
                target: "AppImage",
                arch: ["x64"],
              },
            ],
          },
        },
      },
      allowedFailures,
    );
    verifier.inspectPackageMetadata(
      {
        scripts: {
          "package:flatpak": "flatpak-builder build",
          "package:portable": "electron-builder --linux AppImage --publish never",
          "package:tarball": "tar -czf release/bucky.tar.gz dist",
          "package:release": "electron-builder --linux zip",
        },
        build: {
          mac: {
            target: "dmg",
          },
          win: {
            target: "nsis",
          },
          linux: {
            target: [
              "AppImage",
              "deb",
              "custom-installer",
              {
                target: "flatpak",
              },
              {
                target: "tar.gz",
              },
              {
                target: "AppImage",
                arch: ["arm64"],
              },
            ],
          },
        },
      },
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "scripts.package:flatpak is blocked: post-MVP package artifact script",
      "scripts.package:portable is blocked: post-MVP package artifact script",
      "scripts.package:tarball is blocked: post-MVP package artifact script",
      "scripts.package:release is blocked: post-MVP package artifact command",
      "build.mac is blocked: macOS artifacts are post-MVP",
      "build.win is blocked: Windows artifacts are post-MVP",
      "build.linux.target deb is blocked: AppImage is the only MVP package target",
      "build.linux.target custom-installer is blocked: AppImage is the only MVP package target",
      "build.linux.target flatpak is blocked: AppImage is the only MVP package target",
      "build.linux.target tar.gz is blocked: AppImage is the only MVP package target",
      "build.linux.target AppImage arch arm64 is blocked: x64 AppImage is the only MVP artifact architecture",
      "build.linux.target must include an explicit x64 AppImage target",
    ]);
  });

  it("reports missing or malformed AppImage package target metadata", async () => {
    const verifier = await loadVerifier();
    const singleTargetFailures: string[] = [];
    const missingLinuxFailures: string[] = [];
    const missingTargetFailures: string[] = [];
    const malformedTargetFailures: string[] = [];

    verifier.inspectPackageMetadata(
      {
        build: {
          linux: {
            target: {
              target: "AppImage",
              arch: "x64",
            },
          },
        },
      },
      singleTargetFailures,
    );
    verifier.inspectPackageMetadata(
      {
        build: {
          appId: "dev.bucky.app",
        },
      },
      missingLinuxFailures,
    );
    verifier.inspectPackageMetadata(
      {
        build: {
          linux: {},
        },
      },
      missingTargetFailures,
    );
    verifier.inspectPackageMetadata(
      {
        build: {
          linux: {
            target: [{}, [], "AppImage"],
          },
        },
      },
      malformedTargetFailures,
    );

    expect(singleTargetFailures).toEqual([]);
    expect(missingLinuxFailures).toEqual([
      "build.linux.target must include an explicit x64 AppImage target",
    ]);
    expect(missingTargetFailures).toEqual([
      "build.linux.target must include an explicit x64 AppImage target",
    ]);
    expect(malformedTargetFailures).toEqual([
      "build.linux.target entry is malformed: AppImage is the only MVP package target",
      "build.linux.target entry is malformed: AppImage is the only MVP package target",
      "build.linux.target must include an explicit x64 AppImage target",
    ]);
  });

  it("reports post-MVP package artifact workflow commands", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - run: pnpm run package:appimage:prepared",
        "      - run: pnpm run package:flatpak",
        "      - run: electron-builder --linux deb",
        "      - run: |",
        "          pnpm run package:tarball",
        "          flatpak-builder build-dir",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      ".github/workflows/ci.yml:6 is blocked: post-MVP package artifact command",
      ".github/workflows/ci.yml:7 is blocked: post-MVP package artifact command",
      ".github/workflows/ci.yml:9 is blocked: post-MVP package artifact command",
      ".github/workflows/ci.yml:10 is blocked: post-MVP package artifact command",
    ]);
  });

  it("resumes workflow scanning after multiline run blocks", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - run: |",
        "          pnpm run package:appimage:prepared",
        "          flatpak-builder build-dir",
        "      - run: electron-builder --linux deb",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      ".github/workflows/ci.yml:7 is blocked: post-MVP package artifact command",
      ".github/workflows/ci.yml:8 is blocked: post-MVP package artifact command",
    ]);
  });

  it("ignores blank and comment lines inside multiline workflow run blocks", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowSource(
      ".github/workflows/ci.yml",
      [
        "name: CI",
        "jobs:",
        "  linux:",
        "    steps:",
        "      - run: |",
        "          # pnpm run package:flatpak",
        "          ",
        "          pnpm run package:appimage:prepared",
        "      - run: pnpm run package:zip",
      ].join("\n"),
      failures,
    );

    expect(failures).toEqual([
      ".github/workflows/ci.yml:9 is blocked: post-MVP package artifact command",
    ]);
  });

  it("requires MVP CI workflow commands and AppImage artifact upload settings", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const missingFailures: string[] = [];

    verifier.inspectWorkflowRequirements(
      [
        {
          path: ".github/workflows/ci.yml",
          content: [
            "name: CI",
            "jobs:",
            "  linux:",
            "    steps:",
            "      - run: pnpm install --frozen-lockfile",
            "      - run: pnpm run check",
            "      - run: pnpm run coverage",
            "      - run: pnpm run test:minio",
            "      - run: pnpm run test:minio:tls",
            "      - run: pnpm run build",
            "      - run: pnpm run package:appimage:prepared",
            "      - run: pnpm run verify:appimage",
            "      - uses: actions/upload-artifact@v4",
            "        with:",
            "          path: release/*.AppImage",
            "          if-no-files-found: error",
            "      - run: pnpm run test:e2e",
            "      - name: Optional MinIO integration tests",
            "        if: ${{ env.BUCKY_TEST_S3_ENDPOINT != '' && env.BUCKY_TEST_S3_ACCESS_KEY != '' && env.BUCKY_TEST_S3_SECRET_KEY != '' && env.BUCKY_TEST_S3_BUCKET != '' }}",
            "      - run: pnpm run test:integration",
          ].join("\n"),
        },
      ],
      allowedFailures,
    );
    verifier.inspectWorkflowRequirements(
      [
        {
          path: ".github/workflows/ci.yml",
          content: [
            "name: CI",
            "jobs:",
            "  linux:",
            "    steps:",
            "      - run: pnpm install --frozen-lockfile",
            "      - run: pnpm run check",
            "      - run: pnpm run package:appimage:prepared",
          ].join("\n"),
        },
      ],
      missingFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(missingFailures).toEqual([
      "CI workflow is missing required run command: pnpm run coverage",
      "CI workflow is missing required run command: pnpm run test:minio",
      "CI workflow is missing required run command: pnpm run test:minio:tls",
      "CI workflow is missing required run command: pnpm run build",
      "CI workflow is missing required run command: pnpm run verify:appimage",
      "CI workflow is missing required run command: pnpm run test:e2e",
      "CI workflow is missing required run command: pnpm run test:integration",
      "CI workflow is missing AppImage artifact upload action",
      "CI workflow is missing AppImage artifact upload path",
      "CI workflow is missing AppImage artifact upload failure mode",
      "CI workflow is missing external integration endpoint gate",
      "CI workflow is missing external integration access-key gate",
      "CI workflow is missing external integration secret-key gate",
      "CI workflow is missing external integration bucket gate",
    ]);
  });

  it("extracts required workflow commands from multiline run blocks", async () => {
    const verifier = await loadVerifier();
    const failures: string[] = [];

    verifier.inspectWorkflowRequirements(
      [
        {
          path: ".github/workflows/ci.yml",
          content: [
            "name: CI",
            "jobs:",
            "  linux:",
            "    steps:",
            "      - run: |",
            "          pnpm install --frozen-lockfile",
            "          pnpm run check",
            "          pnpm run coverage",
            "          pnpm run test:minio",
            "          pnpm run test:minio:tls",
            "      - run: >",
            "          pnpm run build",
            "          pnpm run package:appimage:prepared",
            "          pnpm run verify:appimage",
            "      - uses: actions/upload-artifact@v4",
            "        with:",
            "          path: release/*.AppImage",
            "          if-no-files-found: error",
            "      - run: pnpm run test:e2e",
            "      - name: External integration",
            "        if: ${{ env.BUCKY_TEST_S3_ENDPOINT != '' && env.BUCKY_TEST_S3_ACCESS_KEY != '' && env.BUCKY_TEST_S3_SECRET_KEY != '' && env.BUCKY_TEST_S3_BUCKET != '' }}",
            "        run: pnpm run test:integration",
          ].join("\n"),
        },
      ],
      failures,
    );

    expect(failures).toEqual([]);
  });

  it("allows first-party upload production source paths", async () => {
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

    expect(failures).toEqual([]);
  });

  it("blocks proxy configuration surfaces while allowing environment proxy support", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/main/s3Adapter.ts",
      [
        "const hint = 'Check proxy environment variables.';",
        "const agent = new ProxyAgent({ getProxyForUrl });",
        "const envNames = ['HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY'];",
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "interface ProxySettings { proxyUrl: string }",
        "function setProxy(input: ProxySettings) { return input.proxyUrl; }",
        "const label = 'Proxy settings';",
        '<button aria-label="Configure proxy">Configure proxy</button>',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: proxy configuration API",
      "src/renderer/src/App.tsx is blocked: proxy configuration UI",
    ]);
  });

  it("blocks search/index UI wording while allowing loaded-row filter wording", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        'const icon = "Search";',
        'const filter = "Filter loaded rows";',
        'const partial = "Load all and filter";',
        "parsed.searchParams.set(key, '[REDACTED]');",
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        'const placeholder = "Search current bucket";',
        'const prefixSearch = "Search current prefix";',
        'const visibleRows = "Search visible rows";',
        '<input aria-label="Search loaded rows" />',
        '<input placeholder="Search rows" />',
        "<button>Search this prefix</button>",
        "<button>Search all buckets</button>",
        'const roadmap = "Persistent bucket index";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: whole-bucket search/index UI",
    ]);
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

  it("reports non-S3 object store APIs and UI while allowing S3-compatible provider wording", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/shared/providers.ts",
      [
        'const custom = "Custom S3-compatible provider";',
        'const note = "Use for endpoints that do not match a built-in provider profile.";',
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "interface AzureBlobConnection { accountName: string }",
        "const client = new BlobServiceClient(url);",
        "function openGcsBucket(input: GcsBucket) { return input; }",
        '<button aria-label="Azure Blob">Azure Blob</button>',
        'const google = "Google Cloud Storage";',
        'const bucket = "GCS bucket";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: non-S3 object store API",
      "src/renderer/src/App.tsx is blocked: non-S3 object store UI",
    ]);
  });

  it("reports cross-connection copy and move APIs and UI while allowing single-connection moves", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        'const title = "Move object";',
        'const warning = "Rename and move use server-side copy, then delete the original.";',
        'const scope = "Can move across buckets on the same connection.";',
        "function startMove(input: { connectionId: string; destinationBucket: string }) {",
        "  return input;",
        "}",
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "interface CrossConnectionCopy { sourceConnectionId: string; destinationConnectionId: string }",
        "function copyAcrossProviders(input: CrossConnectionCopy) { return input; }",
        "function startCrossConnectionMove(input: { targetConnectionId: string }) { return input; }",
        '<button aria-label="Copy to connection">Copy to connection</button>',
        'const menu = "Cross-provider move";',
        'const label = "Destination provider";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: cross-connection/provider copy or move API",
      "src/renderer/src/App.tsx is blocked: cross-connection/provider copy or move UI",
    ]);
  });

  it("reports sync and mirror APIs and UI while allowing unrelated synchronization wording", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/main/errors.ts",
      [
        'const hint = "Synchronize the system clock and retry.";',
        'const clipboardNote = "Clipboard history sync is outside app control.";',
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "interface SyncRequest { bucket: string }",
        "function startMirror(input: MirrorRequest) { return input; }",
        "function syncBucket(input: SyncRequest) { return input; }",
        '<button aria-label="Sync bucket">Sync bucket</button>',
        'const mode = "Two-way sync";',
        'const action = "Mirror to local";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: sync or mirror workflow API",
      "src/renderer/src/App.tsx is blocked: sync or mirror workflow UI",
    ]);
  });

  it("reports parallel multipart download APIs and UI while allowing Range resume", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/main/operationQueue.ts",
      [
        "const rangeHeader = current > 0 ? `bytes=${current}-` : undefined;",
        'const retryLabel = "Retry with Range resume";',
        'const selection = "Shift-click extends a range in the object list.";',
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "interface MultipartDownloadRequest { key: string; partSize: number }",
        "function startParallelDownload(input: ParallelDownloadRequest) { return input; }",
        "function downloadRanges(input: RangedDownloadRequest) { return input; }",
        '<button aria-label="Parallel download">Parallel download</button>',
        'const label = "Download in parts";',
        'const mode = "Ranged download";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: parallel/ranged multipart download API",
      "src/renderer/src/App.tsx is blocked: parallel/ranged multipart download UI",
    ]);
  });

  it("reports multi-window APIs and UI while allowing the primary window and tabs", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/main/index.ts",
      [
        "mainWindow = new BrowserWindow(createMainWindowOptions(preloadPath));",
        'const tabLabel = "New Tab";',
        "function createMainWindowOptions(preload: string) { return { preload }; }",
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "interface NewWindowRequest { tabId: string }",
        "function createAdditionalWindow(input: NewWindowRequest) { return input; }",
        "function openNewWindow() { return undefined; }",
        '<button aria-label="New Window">New Window</button>',
        'const action = "Open in new window";',
        'const move = "Move tab to new window";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: multi-window workflow API",
      "src/renderer/src/App.tsx is blocked: multi-window workflow UI",
    ]);
  });

  it("reports self-update APIs and UI while allowing normal state update names", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/main/ipc.ts",
      [
        "function updateTab(input: unknown) { return input; }",
        "function updateConnection(input: unknown) { return input; }",
        'const label = "Update metadata";',
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/main/index.ts",
      [
        "autoUpdater.checkForUpdates();",
        "autoUpdater.downloadUpdate();",
        "autoUpdater.quitAndInstall();",
        '<button aria-label="Check for updates">Check for updates</button>',
        'const status = "Update available";',
        'const action = "Restart to update";',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/main/index.ts is blocked: self-update workflow API",
      "src/main/index.ts is blocked: self-update workflow UI",
    ]);
  });

  it("reports post-MVP workflow APIs and UI while allowing current single-object actions", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        '<button aria-label="Create presigned URL">Create Presigned URL</button>',
        '<button aria-label="Rewrite metadata">Rewrite metadata</button>',
        'const warning = "Deletes create delete markers and previous versions are not purged.";',
        "const storageClass = row.storageClass;",
        'const storageColumn = "Storage class";',
        'const rewrite = "Metadata changes use a server-side rewrite.";',
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "export interface BulkPresignRequest { keys: string[] }",
        "function bulkPresign(input: BulkPresignRequest) {",
        "  return ipc.invoke('presign:bulk', input);",
        "}",
        '<button aria-label="Create presigned URLs">Create presigned URLs</button>',
        "export interface BulkMetadataRewriteRequest { keys: string[] }",
        '<button aria-label="Rewrite selected metadata">Rewrite selected metadata</button>',
        "new ListObjectVersionsCommand({ Bucket, Prefix });",
        "function listObjectVersions() { return undefined; }",
        "function downloadObjectVersion(input: ObjectVersionRequest) {",
        "  return ipc.invoke('object:download-version', input);",
        "}",
        '<button aria-label="Version history">Version history</button>',
        '<button aria-label="Restore object version">Restore object version</button>',
        '<button aria-label="Show versions">Show versions</button>',
        "new PutObjectAclCommand({ Bucket, Key });",
        "new PutBucketLifecycleConfigurationCommand({ Bucket });",
        '<button aria-label="Lifecycle rules">Lifecycle rules</button>',
        "interface StorageClassUpdate { storageClass: string }",
        "function setStorageClass(input: StorageClassUpdate) { return input.storageClass; }",
        '<button aria-label="Change storage class">Change storage class</button>',
        "interface EncryptionSettings { serverSideEncryption: string }",
        "function setObjectEncryption(input: EncryptionSettings) { return input; }",
        '<button aria-label="Server-side encryption">Encryption settings</button>',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: bulk presign API",
      "src/renderer/src/App.tsx is blocked: bulk presign IPC channel",
      "src/renderer/src/App.tsx is blocked: bulk presign UI",
      "src/renderer/src/App.tsx is blocked: bulk metadata rewrite API",
      "src/renderer/src/App.tsx is blocked: bulk metadata rewrite UI",
      "src/renderer/src/App.tsx is blocked: object version history workflow",
      "src/renderer/src/App.tsx is blocked: object version history IPC channel",
      "src/renderer/src/App.tsx is blocked: object version history UI",
      "src/renderer/src/App.tsx is blocked: ACL/object-lock/lifecycle editing API",
      "src/renderer/src/App.tsx is blocked: ACL/object-lock/lifecycle editing UI",
      "src/renderer/src/App.tsx is blocked: storage-class/encryption editing API",
      "src/renderer/src/App.tsx is blocked: storage-class/encryption editing UI",
    ]);
  });

  it("reports post-MVP PDF and video preview paths while allowing generic preview fallback", async () => {
    const verifier = await loadVerifier();
    const allowedFailures: string[] = [];
    const blockedFailures: string[] = [];

    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        '<button aria-label="Preview object">Preview Object</button>',
        'const fallback = "Unsupported preview type. Download the object to inspect it.";',
        'const pdfFallback = "PDF files use the generic unsupported preview fallback.";',
        'const videoFallback = "Video files use the generic unsupported preview fallback.";',
      ].join("\n"),
      allowedFailures,
    );
    verifier.inspectProductionSource(
      "src/renderer/src/App.tsx",
      [
        "function PdfPreviewPane() { return null; }",
        "function previewVideo(key: string) {",
        "  return ipc.invoke('preview:video', key);",
        "}",
        '<button aria-label="Preview PDF">Preview PDF</button>',
        '<button aria-label="Play video">Play video</button>',
      ].join("\n"),
      blockedFailures,
    );

    expect(allowedFailures).toEqual([]);
    expect(blockedFailures).toEqual([
      "src/renderer/src/App.tsx is blocked: PDF/video preview API",
      "src/renderer/src/App.tsx is blocked: PDF/video preview IPC channel",
      "src/renderer/src/App.tsx is blocked: PDF/video preview UI",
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

  it("fails when nested production source introduces folder-marker APIs", async () => {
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
      await writeNestedFile(
        join(root, "src/renderer/src/folders/actions.ts"),
        "startFolderMarker();",
      );
      await writeNestedFile(join(root, "src/renderer/src/notes.md"), "Upload docs only");

      await expect(verifier.verifyMvpScope(root)).rejects.toThrow(
        "src/renderer/src/folders/actions.ts is blocked: folder marker creation API",
      );
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails closed when the workflow path is not a directory", async () => {
    const verifier = await loadVerifier();
    const root = await mkdtemp(join(tmpdir(), "bucky-mvp-scope-workflow-path-fail-"));
    try {
      await writeFile(
        join(root, "package.json"),
        JSON.stringify({
          dependencies: {
            "@aws-sdk/client-s3": "^3.0.0",
          },
        }),
      );
      await writeNestedFile(join(root, ".github/workflows"), "not a directory");

      await expect(verifier.verifyMvpScope(root)).rejects.toMatchObject({ code: "ENOTDIR" });
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("fails when CI workflows introduce post-MVP packaging", async () => {
    const verifier = await loadVerifier();
    const root = await mkdtemp(join(tmpdir(), "bucky-mvp-scope-workflow-fail-"));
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
        join(root, ".github/workflows/ci.yml"),
        ["name: CI", "jobs:", "  linux:", "    steps:", "      - run: pnpm run package:zip"].join(
          "\n",
        ),
      );

      await expect(verifier.verifyMvpScope(root)).rejects.toThrow(
        ".github/workflows/ci.yml:5 is blocked: post-MVP package artifact command",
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
