import type {
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export const browserViewConnectionId = "connection-1" as ConnectionId;
export const browserViewTabId = "tab-1" as TabId;

export function browserViewObjectRows(): ObjectRow[] {
  return [
    browserObjectRow("object:beta.txt", "beta.txt", { contentType: "text/plain", size: 200 }),
    browserObjectRow("object:gamma.json", "gamma.json", {
      contentType: "application/json",
      size: 300,
    }),
    browserObjectRow("object:alpha.txt", "alpha.txt", { contentType: "text/plain", size: 100 }),
  ];
}

export function browserConnection(patch: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    acceptedHttpWarning: false,
    acceptedTlsWarning: false,
    addressing: "virtual",
    bucketRegions: {},
    createdAt: "2026-06-21T00:00:00.000Z",
    displayName: "AWS",
    endpoint: "",
    id: browserViewConnectionId,
    maskedAccessKeyId: "AKIA...EXAMPLE",
    pinnedBuckets: [],
    provider: "aws-s3",
    region: "us-east-1",
    secretStorage: "keyring",
    skipTlsVerify: false,
    status: "unverified",
    updatedAt: "2026-06-21T00:00:00.000Z",
    ...patch,
  };
}

export function browserTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId: browserViewConnectionId,
    filterText: "",
    id: browserViewTabId,
    loaded: true,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}

export function browserObjectPage(
  rowsForPage: ObjectRow[],
  patch: Partial<ObjectPageState> = {},
): ObjectPageState {
  return {
    fullyLoaded: true,
    isTruncated: false,
    loading: false,
    rows: rowsForPage,
    status: "End of prefix.",
    ...patch,
  };
}

function browserObjectRow(
  id: string,
  displayName: string,
  patch: Partial<ObjectRow> = {},
): ObjectRow {
  return {
    displayName,
    id,
    key: displayName,
    type: "object",
    ...patch,
  };
}
