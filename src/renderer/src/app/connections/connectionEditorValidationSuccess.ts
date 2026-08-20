import type {
  BrowseTabState,
  ConnectionMetadata,
  ValidationResult,
} from "../../../../shared/types.js";
import { isActiveConnectionDialogSource } from "../../state/dialogSourceActiveGuards.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type {
  ConnectionEditorApplyConfigSnapshot,
  ConnectionEditorLoadBuckets,
  ConnectionEditorValidationApi,
} from "./connectionEditorActionTypes.js";
import {
  connectionTestedDialogState,
  pendingConnectionValidationDialogUpdate,
  refreshedConnectionForValidation,
} from "./connectionEditorDialogState.js";

export async function applyConnectionEditorValidationSuccess({
  api,
  applyConfigSnapshot,
  connection,
  latestActiveTab,
  loadBuckets,
  setDialog,
  source,
  validation,
}: {
  api: ConnectionEditorValidationApi;
  applyConfigSnapshot: ConnectionEditorApplyConfigSnapshot;
  connection: ConnectionMetadata;
  latestActiveTab(): BrowseTabState | undefined;
  loadBuckets: ConnectionEditorLoadBuckets;
  setDialog(update: DialogStateUpdater): void;
  source?: ConnectionDialogSource;
  validation: ValidationResult;
}): Promise<void> {
  const next = await api.snapshot();
  const refreshedConnection = refreshedConnectionForValidation(next, connection);
  applyConfigSnapshot(next);
  setDialog(
    pendingConnectionValidationDialogUpdate(
      connection.id,
      connectionTestedDialogState(refreshedConnection, validation),
    ),
  );
  const refreshedActiveTab = next.state.tabs.find((tab) => tab.id === next.state.activeTabId);
  if (
    refreshedActiveTab?.connectionId === connection.id &&
    (!source || isActiveConnectionDialogSource(latestActiveTab(), source))
  ) {
    void loadBuckets(connection.id, source ? { source } : {});
  }
}
