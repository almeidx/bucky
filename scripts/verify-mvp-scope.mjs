#!/usr/bin/env node
import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative, resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const SOURCE_DIRS = ["src/shared", "src/main", "src/preload", "src/renderer/src"];
const SOURCE_EXTENSIONS = new Set([".cjs", ".js", ".jsx", ".mjs", ".ts", ".tsx"]);
const DEPENDENCY_GROUPS = ["dependencies", "devDependencies", "optionalDependencies"];
const WORKFLOW_DIRECTORY = ".github/workflows";
const WORKFLOW_FILE_PATTERN = /\.ya?ml$/u;
const BLOCKED_PACKAGE_SCRIPT_NAME =
  /^package:(?:7z|appx|deb|dmg|flatpak|mac|mas|msi|nsis|pkg|portable|rpm|snap|tar(?:ball)?|win(?:dows)?|zip)\b/iu;
const BLOCKED_WORKFLOW_PACKAGE_SCRIPT_COMMAND =
  /(?:^|[\s;&|])pnpm\s+run\s+package:(?:7z|appx|deb|dmg|flatpak|mac|mas|msi|nsis|pkg|portable|rpm|snap|tar(?:ball)?|win(?:dows)?|zip)\b/iu;
const REQUIRED_WORKFLOW_RUN_COMMANDS = [
  { command: "pnpm install --frozen-lockfile", pattern: /^pnpm\s+install\s+--frozen-lockfile$/u },
  { command: "pnpm run check", pattern: /^pnpm\s+run\s+check$/u },
  { command: "pnpm run coverage", pattern: /^pnpm\s+run\s+coverage$/u },
  { command: "pnpm run test:minio", pattern: /^pnpm\s+run\s+test:minio$/u },
  { command: "pnpm run test:minio:tls", pattern: /^pnpm\s+run\s+test:minio:tls$/u },
  { command: "pnpm run build", pattern: /^pnpm\s+run\s+build$/u },
  {
    command: "pnpm run package:appimage:prepared",
    pattern: /^pnpm\s+run\s+package:appimage:prepared$/u,
  },
  { command: "pnpm run verify:appimage", pattern: /^pnpm\s+run\s+verify:appimage$/u },
  { command: "pnpm run test:e2e", pattern: /^pnpm\s+run\s+test:e2e$/u },
  { command: "pnpm run test:integration", pattern: /^pnpm\s+run\s+test:integration$/u },
];
const REQUIRED_WORKFLOW_SNIPPETS = [
  { label: "AppImage artifact upload action", pattern: /uses:\s*actions\/upload-artifact@v4/u },
  { label: "AppImage artifact upload path", pattern: /path:\s*release\/\*\.AppImage/u },
  { label: "AppImage artifact upload failure mode", pattern: /if-no-files-found:\s*error/u },
  {
    label: "external integration endpoint gate",
    pattern: /env\.BUCKY_TEST_S3_ENDPOINT\s*!=\s*''/u,
  },
  {
    label: "external integration access-key gate",
    pattern: /env\.BUCKY_TEST_S3_ACCESS_KEY\s*!=\s*''/u,
  },
  {
    label: "external integration secret-key gate",
    pattern: /env\.BUCKY_TEST_S3_SECRET_KEY\s*!=\s*''/u,
  },
  {
    label: "external integration bucket gate",
    pattern: /env\.BUCKY_TEST_S3_BUCKET\s*!=\s*''/u,
  },
];
const BLOCKED_PACKAGE_SCRIPT_COMMANDS = [
  {
    pattern:
      /\belectron-builder\b[\s\S]*\b(?:7z|appx|deb|dmg|flatpak|mac|mas|msi|nsis|pkg|portable|rpm|snap|tar\.gz|win|windows|zip)\b/iu,
    reason: "post-MVP package artifact command",
  },
  {
    pattern: /\bflatpak-builder\b/u,
    reason: "post-MVP package artifact command",
  },
];
const BLOCKED_WORKFLOW_RUN_COMMANDS = [
  ...BLOCKED_PACKAGE_SCRIPT_COMMANDS,
  {
    pattern: BLOCKED_WORKFLOW_PACKAGE_SCRIPT_COMMAND,
    reason: "post-MVP package artifact command",
  },
];
const BLOCKED_DEPENDENCIES = [
  { pattern: /^@aws-sdk\/lib-storage$/u, reason: "direct object upload helper SDK" },
  { pattern: /^uppy$/u, reason: "browser upload UI/runtime" },
  { pattern: /^@uppy\//u, reason: "browser upload UI/runtime" },
  { pattern: /^dropzone$/u, reason: "browser upload UI/runtime" },
  { pattern: /^@azure\/storage-blob$/u, reason: "non-S3 object store SDK" },
  { pattern: /^@google-cloud\/storage$/u, reason: "non-S3 object store SDK" },
  { pattern: /^electron-updater$/u, reason: "self-update runtime" },
  { pattern: /^pdfjs-dist$/u, reason: "PDF preview runtime" },
  { pattern: /^react-pdf$/u, reason: "PDF preview runtime" },
  { pattern: /^@react-pdf\/renderer$/u, reason: "PDF preview runtime" },
  { pattern: /^hls\.js$/u, reason: "video preview runtime" },
  { pattern: /^video\.js$/u, reason: "video preview runtime" },
  { pattern: /^@videojs\//u, reason: "video preview runtime" },
];
const BLOCKED_SOURCE_PATTERNS = [
  {
    pattern: /\bPutObjectCommand\b/u,
    reason: "direct object upload command",
  },
  {
    pattern: /\bOperationKind\b[\s\S]*?\bupload\b/u,
    reason: "upload operation kind",
  },
  {
    pattern: /\bstartUpload\b/u,
    reason: "upload start API",
  },
  {
    pattern: /\b(?:UploadRequest|UploadResult)\b/u,
    reason: "upload request/result model",
  },
  {
    pattern: /["'](?:object:upload|upload:[^"']*)["']/u,
    reason: "upload IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bUpload\s+(?:file|files|folder|folders|object|objects|prefix|prefixes)\b|\b(?:Choose|Select)\s+[^"'`]*\s+to upload\b|\bDrop files\b)[^"'`]*["'`]|aria-label=["'][^"']*\bUpload\b[^"']*["']|>\s*Upload(?:\s+(?:file|files|folder|folders|object|objects|prefix|prefixes))?\s*<)/iu,
    reason: "user-facing upload UI",
  },
  {
    pattern: /\b(?:CreateFolderMarker|FolderMarkerRequest|createFolderMarker|startFolderMarker)\b/u,
    reason: "folder marker creation API",
  },
  {
    pattern: /["'](?:folder:create|folder-marker:create|prefix:create)["']/u,
    reason: "folder marker creation IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Create|New)\s+(?:folder|prefix)\b|\bCreate\s+folder marker\b)[^"'`]*["'`]|aria-label=["'][^"']*\b(?:Create|New)\s+(?:folder|prefix)\b[^"']*["']|>\s*(?:Create|New)\s+(?:folder|prefix)\s*<)/iu,
    reason: "folder marker creation UI",
  },
  {
    pattern:
      /\b(?:AzureBlobProvider|AzureBlobConnection|AzureBlobRequest|BlobServiceClient|ContainerClient|BlockBlobClient|GoogleCloudStorageProvider|GoogleCloudStorageConnection|GoogleCloudStorageRequest|GcsProvider|GcsConnection|GcsBucket|GCSBucket)\b/u,
    reason: "non-S3 object store API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bAzure\s+Blob\b|\bAzure\s+Storage\b|\bGoogle\s+Cloud\s+Storage\b|\bGCS\s+bucket\b|\bCloud\s+Storage\s+bucket\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bAzure\s+Blob\b|\bAzure\s+Storage\b|\bGoogle\s+Cloud\s+Storage\b|\bGCS\s+bucket\b|\bCloud\s+Storage\s+bucket\b)[^"']*["']|>\s*(?:Azure\s+Blob|Azure\s+Storage|Google\s+Cloud\s+Storage|GCS\s+bucket|Cloud\s+Storage\s+bucket)\s*<)/iu,
    reason: "non-S3 object store UI",
  },
  {
    pattern:
      /\b(?:CrossConnectionCopy|CrossConnectionMove|CrossProviderCopy|CrossProviderMove|copyAcrossConnections|moveAcrossConnections|copyAcrossProviders|moveAcrossProviders|startCrossConnectionCopy|startCrossConnectionMove|startCrossProviderCopy|startCrossProviderMove|sourceConnectionId|destinationConnectionId|targetConnectionId)\b/u,
    reason: "cross-connection/provider copy or move API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Cross-connection|Cross-provider)\s+(?:copy|move)\b|\b(?:Copy|Move)\s+(?:to|across)\s+(?:connection|provider)s?\b|\b(?:Choose|Select)\s+destination\s+(?:connection|provider)\b|\b(?:Destination|Target)\s+(?:connection|provider)\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\b(?:Cross-connection|Cross-provider)\s+(?:copy|move)\b|\b(?:Copy|Move)\s+(?:to|across)\s+(?:connection|provider)s?\b|\b(?:Choose|Select)\s+destination\s+(?:connection|provider)\b|\b(?:Destination|Target)\s+(?:connection|provider)\b)[^"']*["']|>\s*(?:(?:Cross-connection|Cross-provider)\s+(?:copy|move)|(?:Copy|Move)\s+(?:to|across)\s+(?:connection|provider)s?|(?:Choose|Select)\s+destination\s+(?:connection|provider)|(?:Destination|Target)\s+(?:connection|provider))\s*<)/iu,
    reason: "cross-connection/provider copy or move UI",
  },
  {
    pattern:
      /\b(?:SyncJob|MirrorJob|SyncRequest|MirrorRequest|startSync|startMirror|syncBucket|mirrorBucket|syncPrefix|mirrorPrefix|watchAndSync|watchAndMirror)\b/u,
    reason: "sync or mirror workflow API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Sync|Mirror|Synchronize)\s+(?:bucket|prefix|object|objects|selected|selection|folder|folders)\b|\b(?:One-way|Two-way)\s+sync\b|\bMirror\s+to\s+(?:local|remote|bucket)\b|\bWatch\s+and\s+(?:sync|mirror)\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\b(?:Sync|Mirror|Synchronize)\s+(?:bucket|prefix|object|objects|selected|selection|folder|folders)\b|\b(?:One-way|Two-way)\s+sync\b|\bMirror\s+to\s+(?:local|remote|bucket)\b|\bWatch\s+and\s+(?:sync|mirror)\b)[^"']*["']|>\s*(?:(?:Sync|Mirror|Synchronize)\s+(?:bucket|prefix|object|objects|selected|selection|folder|folders)|(?:One-way|Two-way)\s+sync|Mirror\s+to\s+(?:local|remote|bucket)|Watch\s+and\s+(?:sync|mirror))\s*<)/iu,
    reason: "sync or mirror workflow UI",
  },
  {
    pattern:
      /\b(?:ParallelDownload|ParallelDownloadRequest|MultipartDownload|MultipartDownloadRequest|RangedDownload|RangedDownloadRequest|downloadPart|downloadParts|downloadRanges|startParallelDownload|startMultipartDownload|startRangedDownload)\b/u,
    reason: "parallel/ranged multipart download API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bParallel\s+download\b|\bMultipart\s+download\b|\bMulti-part\s+download\b|\bRanged\s+download\b|\bDownload\s+in\s+parts\b|\bSplit\s+download\s+into\s+(?:parts|ranges)\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bParallel\s+download\b|\bMultipart\s+download\b|\bMulti-part\s+download\b|\bRanged\s+download\b|\bDownload\s+in\s+parts\b|\bSplit\s+download\s+into\s+(?:parts|ranges)\b)[^"']*["']|>\s*(?:Parallel\s+download|Multipart\s+download|Multi-part\s+download|Ranged\s+download|Download\s+in\s+parts|Split\s+download\s+into\s+(?:parts|ranges))\s*<)/iu,
    reason: "parallel/ranged multipart download UI",
  },
  {
    pattern:
      /\b(?:NewWindowRequest|WindowSpawnRequest|createAdditionalWindow|createSecondaryWindow|openNewWindow|startNewWindow|spawnWindow)\b/u,
    reason: "multi-window workflow API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bNew\s+Window\b|\bOpen\s+in\s+(?:a\s+)?new\s+window\b|\bMove\s+tab\s+to\s+new\s+window\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bNew\s+Window\b|\bOpen\s+in\s+(?:a\s+)?new\s+window\b|\bMove\s+tab\s+to\s+new\s+window\b)[^"']*["']|>\s*(?:New\s+Window|Open\s+in\s+(?:a\s+)?new\s+window|Move\s+tab\s+to\s+new\s+window)\s*<)/iu,
    reason: "multi-window workflow UI",
  },
  {
    pattern:
      /\b(?:autoUpdater|AutoUpdateSettings|UpdateAvailableNotification|checkForUpdates|downloadUpdate|quitAndInstall|setFeedURL)\b/u,
    reason: "self-update workflow API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bCheck\s+for\s+updates\b|\bAutomatic\s+updates\b|\bUpdate\s+available\b|\bInstall\s+update\b|\bRestart\s+to\s+update\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bCheck\s+for\s+updates\b|\bAutomatic\s+updates\b|\bUpdate\s+available\b|\bInstall\s+update\b|\bRestart\s+to\s+update\b)[^"']*["']|>\s*(?:Check\s+for\s+updates|Automatic\s+updates|Update\s+available|Install\s+update|Restart\s+to\s+update)\s*<)/iu,
    reason: "self-update workflow UI",
  },
  {
    pattern: /\b(?:BulkPresign|BulkPresignRequest|bulkPresign|startBulkPresign)\b/u,
    reason: "bulk presign API",
  },
  {
    pattern: /["'](?:object:presign-bulk|presign:bulk|bulk-presign(?::[^"']*)?)["']/u,
    reason: "bulk presign IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bBulk\s+presign\b|\bPresign\s+selected\b|\bCreate\s+presigned\s+URLs\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bBulk\s+presign\b|\bPresign\s+selected\b|\bCreate\s+presigned\s+URLs\b)[^"']*["']|>\s*(?:Bulk\s+presign|Presign\s+selected|Create\s+presigned\s+URLs)\s*<)/iu,
    reason: "bulk presign UI",
  },
  {
    pattern:
      /\b(?:BulkMetadataRewrite|BulkMetadataRewriteRequest|bulkMetadataRewrite|startBulkMetadataRewrite)\b/u,
    reason: "bulk metadata rewrite API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bBulk\s+metadata\s+rewrite\b|\bRewrite\s+selected\s+metadata\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bBulk\s+metadata\s+rewrite\b|\bRewrite\s+selected\s+metadata\b)[^"']*["']|>\s*(?:Bulk\s+metadata\s+rewrite|Rewrite\s+selected\s+metadata)\s*<)/iu,
    reason: "bulk metadata rewrite UI",
  },
  {
    pattern:
      /\b(?:ListObjectVersionsCommand|VersionHistory|ObjectVersionHistory|ObjectVersionRequest|VersionSpecific(?:Download|Delete|Restore)|listObjectVersions|showObjectVersions|downloadObjectVersion|deleteObjectVersion|restoreObjectVersion|startVersion(?:Download|Delete|Restore))\b/u,
    reason: "object version history workflow",
  },
  {
    pattern:
      /["'](?:object:versions|object:version-history|object:download-version|object:delete-version|object:restore-version|version-history(?::[^"']*)?)["']/u,
    reason: "object version history IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bVersion\s+history\b|\bManage\s+versions\b|\bList\s+object\s+versions\b|\bShow\s+(?:object\s+)?versions\b|\bObject\s+versions\b|\b(?:Download|Delete|Restore)\s+(?:object\s+)?version\b|\bVersion-specific\s+(?:download|delete|restore)\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bVersion\s+history\b|\bManage\s+versions\b|\bList\s+object\s+versions\b|\bShow\s+(?:object\s+)?versions\b|\bObject\s+versions\b|\b(?:Download|Delete|Restore)\s+(?:object\s+)?version\b|\bVersion-specific\s+(?:download|delete|restore)\b)[^"']*["']|>\s*(?:Version\s+history|Manage\s+versions|List\s+object\s+versions|Show\s+(?:object\s+)?versions|Object\s+versions|(?:Download|Delete|Restore)\s+(?:object\s+)?version|Version-specific\s+(?:download|delete|restore))\s*<)/iu,
    reason: "object version history UI",
  },
  {
    pattern:
      /\b(?:PutObjectAclCommand|PutObjectLegalHoldCommand|PutObjectRetentionCommand|PutObjectLockConfigurationCommand|PutBucketLifecycleConfigurationCommand)\b/u,
    reason: "ACL/object-lock/lifecycle editing API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bEdit\s+ACL\b|\bObject\s+lock\b|\bLifecycle\s+rules\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bEdit\s+ACL\b|\bObject\s+lock\b|\bLifecycle\s+rules\b)[^"']*["']|>\s*(?:Edit\s+ACL|Object\s+lock|Lifecycle\s+rules)\s*<)/iu,
    reason: "ACL/object-lock/lifecycle editing UI",
  },
  {
    pattern:
      /\b(?:StorageClassUpdate|StorageClassEdit|StorageClassSettings|changeStorageClass|setStorageClass|startStorageClassEdit|PutBucketEncryptionCommand|ServerSideEncryption|SSECustomerKey|SSEKMSKeyId|EncryptionSettings|changeObjectEncryption|setObjectEncryption|startEncryptionEdit)\b/u,
    reason: "storage-class/encryption editing API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Edit|Change|Set|Manage)\s+storage\s+class\b|\bStorage\s+class\s+(?:settings|policy)\b|\bServer-side\s+encryption\b|\bEncryption\s+(?:settings|key|mode)\b|\bSSE(?:-KMS|-C)?\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\b(?:Edit|Change|Set|Manage)\s+storage\s+class\b|\bStorage\s+class\s+(?:settings|policy)\b|\bServer-side\s+encryption\b|\bEncryption\s+(?:settings|key|mode)\b|\bSSE(?:-KMS|-C)?\b)[^"']*["']|>\s*(?:(?:Edit|Change|Set|Manage)\s+storage\s+class|Storage\s+class\s+(?:settings|policy)|Server-side\s+encryption|Encryption\s+(?:settings|key|mode)|SSE(?:-KMS|-C)?)\s*<)/iu,
    reason: "storage-class/encryption editing UI",
  },
  {
    pattern:
      /\b(?:PdfPreview\w*|PDFPreview\w*|previewPdf|startPdfPreview|VideoPreview\w*|previewVideo|startVideoPreview)\b/u,
    reason: "PDF/video preview API",
  },
  {
    pattern: /["'](?:object:preview-pdf|object:preview-video|preview:pdf|preview:video)["']/u,
    reason: "PDF/video preview IPC channel",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bPreview\s+PDF\b|\bOpen\s+PDF\s+preview\b|\bRender\s+PDF\b|\bPreview\s+video\b|\bOpen\s+video\s+preview\b|\bPlay\s+video\b|\bStream\s+video\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\bPreview\s+PDF\b|\bOpen\s+PDF\s+preview\b|\bRender\s+PDF\b|\bPreview\s+video\b|\bOpen\s+video\s+preview\b|\bPlay\s+video\b|\bStream\s+video\b)[^"']*["']|>\s*(?:Preview\s+PDF|Open\s+PDF\s+preview|Render\s+PDF|Preview\s+video|Open\s+video\s+preview|Play\s+video|Stream\s+video)\s*<)/iu,
    reason: "PDF/video preview UI",
  },
  {
    pattern:
      /\b(?:ProxyConfiguration|ProxySettings|configureProxy|setProxy|proxyUrl|proxyEndpoint)\b/u,
    reason: "proxy configuration API",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\b(?:Configure|Edit|Set)\s+proxy\b|\bProxy\s+(?:settings|configuration|URL|endpoint|host|port)\b)[^"'`]*["'`]|aria-label=["'][^"']*(?:\b(?:Configure|Edit|Set)\s+proxy\b|\bProxy\s+(?:settings|configuration|URL|endpoint|host|port)\b)[^"']*["']|>\s*(?:Configure\s+proxy|Proxy\s+(?:settings|configuration|URL|endpoint|host|port))\s*<)/iu,
    reason: "proxy configuration UI",
  },
  {
    pattern:
      /(?:["'`][^"'`]*(?:\bSearch\s+(?:current\s+bucket|current\s+prefix|current\s+view|this\s+prefix|all\s+buckets|buckets?|objects?|prefix(?:es)?|rows?|loaded\s+(?:objects?|prefix(?:es)?|rows?)|visible\s+rows)\b|\bPersistent\s+(?:bucket\s+)?index\b|\bCached\s+search\b)[^"'`]*["'`]|(?:aria-label|placeholder)=["'][^"']*\bSearch\s+(?:current\s+bucket|current\s+prefix|current\s+view|this\s+prefix|all\s+buckets|buckets?|objects?|prefix(?:es)?|rows?|loaded\s+(?:objects?|prefix(?:es)?|rows?)|visible\s+rows)\b[^"']*["']|>\s*Search\s+(?:current\s+bucket|current\s+prefix|current\s+view|this\s+prefix|all\s+buckets|buckets?|objects?|prefix(?:es)?|rows?|loaded\s+(?:objects?|prefix(?:es)?|rows?)|visible\s+rows)\s*<)/iu,
    reason: "whole-bucket search/index UI",
  },
];

export function inspectPackageMetadata(packageMetadata, failures) {
  inspectPackageScripts(packageMetadata, failures);
  inspectPackageBuildTargets(packageMetadata, failures);
  for (const group of DEPENDENCY_GROUPS) {
    const dependencies = packageMetadata?.[group];
    if (!dependencies || typeof dependencies !== "object" || Array.isArray(dependencies)) {
      continue;
    }
    for (const dependencyName of Object.keys(dependencies)) {
      const blocked = BLOCKED_DEPENDENCIES.find(({ pattern }) => pattern.test(dependencyName));
      if (blocked) {
        failures.push(`${group}.${dependencyName} is blocked: ${blocked.reason}`);
      }
    }
  }
}

function inspectPackageScripts(packageMetadata, failures) {
  const scripts = packageMetadata?.scripts;
  if (!scripts || typeof scripts !== "object" || Array.isArray(scripts)) {
    return;
  }
  for (const [name, command] of Object.entries(scripts)) {
    const blockedByName = BLOCKED_PACKAGE_SCRIPT_NAME.test(name);
    if (blockedByName) {
      failures.push(`scripts.${name} is blocked: post-MVP package artifact script`);
    }
    if (blockedByName || typeof command !== "string") {
      continue;
    }
    for (const blocked of BLOCKED_PACKAGE_SCRIPT_COMMANDS) {
      if (blocked.pattern.test(command)) {
        failures.push(`scripts.${name} is blocked: ${blocked.reason}`);
      }
    }
  }
}

function inspectPackageBuildTargets(packageMetadata, failures) {
  const build = packageMetadata?.build;
  if (!build || typeof build !== "object" || Array.isArray(build)) {
    return;
  }
  if ("mac" in build) {
    failures.push("build.mac is blocked: macOS artifacts are post-MVP");
  }
  if ("win" in build) {
    failures.push("build.win is blocked: Windows artifacts are post-MVP");
  }

  const linux = build.linux;
  if (!linux || typeof linux !== "object" || Array.isArray(linux)) {
    failures.push("build.linux.target must include an explicit x64 AppImage target");
    return;
  }
  let hasExplicitX64AppImage = false;
  for (const target of normalizedPackageTargets(linux.target)) {
    const targetName = packageTargetName(target);
    if (!targetName) {
      failures.push(
        "build.linux.target entry is malformed: AppImage is the only MVP package target",
      );
      continue;
    }
    if (targetName.toLowerCase() !== "appimage") {
      failures.push(
        `build.linux.target ${targetName} is blocked: AppImage is the only MVP package target`,
      );
      continue;
    }
    const arches = packageTargetArches(target);
    if (arches.includes("x64")) {
      hasExplicitX64AppImage = true;
    }
    for (const arch of arches) {
      if (arch !== "x64") {
        failures.push(
          `build.linux.target AppImage arch ${arch} is blocked: x64 AppImage is the only MVP artifact architecture`,
        );
      }
    }
  }
  if (!hasExplicitX64AppImage) {
    failures.push("build.linux.target must include an explicit x64 AppImage target");
  }
}

function normalizedPackageTargets(targets) {
  if (targets === undefined) {
    return [];
  }
  return Array.isArray(targets) ? targets : [targets];
}

function packageTargetName(target) {
  if (typeof target === "string") {
    return target.trim();
  }
  if (
    target &&
    typeof target === "object" &&
    !Array.isArray(target) &&
    typeof target.target === "string"
  ) {
    return target.target.trim();
  }
  return undefined;
}

function packageTargetArches(target) {
  if (!target || typeof target !== "object" || Array.isArray(target)) {
    return [];
  }
  const arches = Array.isArray(target.arch) ? target.arch : [target.arch];
  return arches
    .filter((arch) => typeof arch === "string")
    .map((arch) => arch.trim().toLowerCase())
    .filter(Boolean);
}

export function inspectProductionSource(path, content, failures) {
  for (const blocked of BLOCKED_SOURCE_PATTERNS) {
    if (blocked.pattern.test(content)) {
      failures.push(`${path} is blocked: ${blocked.reason}`);
    }
  }
}

export function inspectWorkflowSource(path, content, failures) {
  for (const { lineNumber, command } of workflowRunCommands(content)) {
    inspectWorkflowRunCommand(path, lineNumber, command, failures);
  }
}

export function inspectWorkflowRequirements(workflows, failures) {
  if (workflows.length === 0) {
    return;
  }
  const runCommands = workflows.flatMap(({ content }) =>
    workflowRunCommands(content).map(({ command }) => stripShellComment(command)),
  );
  const workflowText = workflows.map(({ content }) => content).join("\n");

  for (const required of REQUIRED_WORKFLOW_RUN_COMMANDS) {
    if (!runCommands.some((command) => required.pattern.test(command))) {
      failures.push(`CI workflow is missing required run command: ${required.command}`);
    }
  }
  for (const required of REQUIRED_WORKFLOW_SNIPPETS) {
    if (!required.pattern.test(workflowText)) {
      failures.push(`CI workflow is missing ${required.label}`);
    }
  }
}

function workflowRunCommands(content) {
  const commands = [];
  const lines = content.split(/\r?\n/u);
  let runBlockIndent = null;

  for (const [index, line] of lines.entries()) {
    const lineNumber = index + 1;
    const trimmed = line.trim();

    if (runBlockIndent !== null) {
      const indent = countLeadingSpaces(line);
      if (trimmed === "" || indent > runBlockIndent) {
        if (trimmed !== "" && !trimmed.startsWith("#")) {
          commands.push({ lineNumber, command: trimmed });
        }
        continue;
      }
      runBlockIndent = null;
    }

    const runMatch = line.match(/^(?<indent>\s*)(?:-\s*)?run:\s*(?<command>.*)$/u);
    if (!runMatch) {
      continue;
    }

    const command = runMatch.groups?.command.trim() ?? "";
    if (command.startsWith("|") || command.startsWith(">")) {
      runBlockIndent = runMatch.groups?.indent.length ?? 0;
      continue;
    }
    commands.push({ lineNumber, command });
  }
  return commands;
}

function inspectWorkflowRunCommand(path, lineNumber, command, failures) {
  const shellCommand = stripShellComment(command);
  for (const blocked of BLOCKED_WORKFLOW_RUN_COMMANDS) {
    if (blocked.pattern.test(shellCommand)) {
      failures.push(`${path}:${lineNumber} is blocked: ${blocked.reason}`);
    }
  }
}

function stripShellComment(command) {
  return command.replace(/\s+#.*$/u, "").trim();
}

function countLeadingSpaces(value) {
  return value.length - value.trimStart().length;
}

export async function verifyMvpScope(root = process.cwd()) {
  const failures = [];
  const packagePath = resolve(root, "package.json");
  const packageMetadata = JSON.parse(await readFile(packagePath, "utf8"));
  inspectPackageMetadata(packageMetadata, failures);

  let inspectedFiles = 0;
  for (const sourceDir of SOURCE_DIRS) {
    const absoluteSourceDir = resolve(root, sourceDir);
    for (const file of await productionSourceFiles(absoluteSourceDir)) {
      inspectedFiles += 1;
      const content = await readFile(file, "utf8");
      inspectProductionSource(relative(root, file), content, failures);
    }
  }
  const workflows = [];
  for (const workflowPath of await collectWorkflowFiles(root)) {
    const content = await readFile(workflowPath, "utf8");
    const path = relative(root, workflowPath);
    workflows.push({ path, content });
    inspectWorkflowSource(path, content, failures);
  }
  inspectWorkflowRequirements(workflows, failures);

  if (failures.length > 0) {
    throw new Error(failures.join("\n"));
  }
  return { inspectedFiles };
}

async function collectWorkflowFiles(root) {
  const directory = resolve(root, WORKFLOW_DIRECTORY);
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  return entries
    .filter((entry) => entry.isFile() && WORKFLOW_FILE_PATTERN.test(entry.name))
    .map((entry) => join(directory, entry.name))
    .sort();
}

async function productionSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await productionSourceFiles(path)));
      continue;
    }
    if (!entry.isFile() || !shouldInspectSourceFile(path)) {
      continue;
    }
    files.push(path);
  }
  return files;
}

function shouldInspectSourceFile(path) {
  const extension = extname(path);
  return (
    SOURCE_EXTENSIONS.has(extension) &&
    !path.endsWith(".test.ts") &&
    !path.endsWith(".test.tsx") &&
    !path.endsWith(".spec.ts") &&
    !path.endsWith(".spec.tsx")
  );
}

/* v8 ignore start */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { inspectedFiles } = await verifyMvpScope();
    console.log(`Verified MVP scope exclusions in ${inspectedFiles} source files.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
/* v8 ignore stop */
