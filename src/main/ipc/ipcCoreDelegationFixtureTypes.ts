import type { Mock } from "vitest";
import type {
  AppConfig,
  AppState,
  ConnectionId,
  ConnectionMetadata,
  SecretPayload,
  TabId,
  TransferId,
} from "../../shared/types.js";

type MockFn<T extends (...args: any[]) => any> = Mock<T>;

export type CoreDelegationFixtures = {
  configStore: {
    snapshot: AppConfig;
    findConnection: MockFn<() => ConnectionMetadata>;
    removeConnection: MockFn<() => Promise<undefined>>;
    setDefaultDownloadDirectory: MockFn<() => Promise<undefined>>;
    setRowSoftCeiling: MockFn<() => Promise<undefined>>;
    setVerboseLogging: MockFn<(value: unknown) => Promise<boolean>>;
    upsertConnection: MockFn<() => Promise<ConnectionMetadata>>;
  };
  connection: ConnectionMetadata;
  connectionId: ConnectionId;
  inputSecret: SecretPayload;
  logger: {
    diagnostics: unknown[];
    setVerbose: MockFn<() => void>;
  };
  queue: {
    cancelOperation: MockFn<() => void>;
    cancelTransfer: MockFn<() => void>;
    retryOperation: MockFn<() => Promise<{ id: string }>>;
    retryTransfer: MockFn<() => Promise<{ id: string }>>;
    startDelete: MockFn<() => Promise<{ id: string }>>;
    startDownload: MockFn<() => Promise<{ id: string }>>;
    startMetadataRewrite: MockFn<() => Promise<{ id: string }>>;
    startRename: MockFn<() => Promise<{ id: string }>>;
    startTagEdit: MockFn<() => Promise<{ id: string }>>;
    startUpload: MockFn<() => Promise<{ id: string }>>;
    transfers: unknown[];
  };
  s3: {
    bucketVersioning: MockFn<() => Promise<string>>;
    createObject: MockFn<
      () => Promise<{
        displayName: string;
        id: string;
        key: string;
        size: number;
        type: string;
      }>
    >;
    deleteBucket: MockFn<() => Promise<undefined>>;
    directJump: MockFn<() => Promise<{ rows: { rows: unknown[] }; treatedAs: string }>>;
    headObject: MockFn<() => Promise<{ key: string }>>;
    invalidateClientCache: MockFn<(connectionId: ConnectionId) => void>;
    listBuckets: MockFn<() => Promise<unknown[]>>;
    listPrefix: MockFn<() => Promise<{ rows: unknown[] }>>;
    presign: MockFn<() => Promise<{ expiresInSeconds: number; url: string; warnings: unknown[] }>>;
    preview: MockFn<() => Promise<{ kind: string; text: string }>>;
    rememberBucketRegion: MockFn<() => Promise<undefined>>;
    testConnection: MockFn<() => Promise<{ checkedAt: string; message: string; ok: boolean }>>;
  };
  secretStore: {
    deleteSecret: MockFn<() => Promise<undefined>>;
    saveSecret: MockFn<() => Promise<undefined>>;
  };
  state: AppState;
  stateStore: {
    closeTab: MockFn<() => Promise<AppState>>;
    setLayout: MockFn<() => Promise<AppState>>;
    snapshot: AppState;
    updateTab: MockFn<() => Promise<AppState>>;
  };
  tabId: TabId;
  transferId: TransferId;
};
