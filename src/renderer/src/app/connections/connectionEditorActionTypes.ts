import type { BuckyApi } from "../../../../preload/api.js";
import type {
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  RendererSnapshot,
} from "../../../../shared/types.js";
import type { ConnectionFormValues } from "../../components/connections/connectionFormTypes.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import type { OptionalConnectionUpdater } from "../../state/appUiStore.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

export type ConnectionEditorApi = Pick<
  BuckyApi,
  "createConnection" | "snapshot" | "testConnection" | "updateConnection"
>;
export type ConnectionEditorApplyConfigSnapshot = (next: RendererSnapshot) => void;
export type ConnectionEditorLoadBuckets = (
  connectionId: ConnectionId,
  options?: { preserveOnError?: boolean; source?: ConnectionDialogSource },
) => Promise<void>;
export type ConnectionEditorSaveApi = Pick<
  ConnectionEditorApi,
  "createConnection" | "updateConnection"
>;
export type ConnectionEditorValidationApi = Pick<
  ConnectionEditorApi,
  "snapshot" | "testConnection"
>;

export interface ConnectionEditorActions {
  openConnectionEditor(connection: ConnectionMetadata): void;
  saveConnection(values: ConnectionFormValues): Promise<void>;
  testConnectionFromEditor(connection?: ConnectionMetadata): Promise<void>;
}

export interface ConnectionEditorActionRunnerOptions {
  activeTab?: BrowseTabState;
  api: ConnectionEditorApi;
  latestDialog(): DialogState;
  applyConfigSnapshot: ConnectionEditorApplyConfigSnapshot;
  latestActiveTab(): BrowseTabState | undefined;
  loadBuckets: ConnectionEditorLoadBuckets;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
  setTestingConnectionId(update: OptionalConnectionUpdater): void;
}
