import type {
  BrowseTabState,
  ConnectionId,
  PresignResult,
  TabId,
} from "../../../../shared/types.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState, MetadataDialogState } from "../../state/dialogStore.js";

const tabId = "tab-1" as TabId;
export const connectionId = "connection-1" as ConnectionId;
export const source: DialogSource = {
  tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "docs/",
};

export function metadataDialog(patch: Partial<MetadataDialogState> = {}): MetadataDialogState {
  return {
    kind: "metadata",
    source,
    key: "docs/report.json",
    contentType: "",
    contentDisposition: "",
    contentEncoding: "",
    cacheControl: "",
    userMetadata: "",
    storageClass: "Standard",
    original: { userMetadata: {} },
    ...patch,
  };
}

export function tagDialog(
  patch: Partial<Extract<DialogState, { kind: "tags" }>> = {},
): Extract<DialogState, { kind: "tags" }> {
  return {
    kind: "tags",
    source,
    key: "docs/report.json",
    tags: "env=stage",
    original: { env: "prod" },
    ...patch,
  };
}

export function presignDialog(
  patch: Partial<Extract<DialogState, { kind: "presign" }>> = {},
): Extract<DialogState, { kind: "presign" }> {
  return {
    kind: "presign",
    source,
    key: "docs/report.json",
    expires: 900,
    filename: "report.json",
    ...patch,
  };
}

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: source.bucket,
    prefix: source.prefix,
    filterText: "",
    selectedKeys: ["docs/report.json"],
    selectedRowIds: ["object:docs/report.json"],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...overrides,
  };
}

export function presignResult(): PresignResult {
  return {
    url: "https://signed.example.test/docs/report.json",
    expiresInSeconds: 120,
    warnings: [],
  };
}
