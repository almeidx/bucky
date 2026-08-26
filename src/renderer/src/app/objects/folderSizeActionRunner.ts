import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import { sameDialogSource } from "../../commands/selectionActionAvailability.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  getFolderSizeBatchRequest,
  getFolderSizePrefixRequests,
  setFolderSizeBatchRequest,
  setFolderSizePrefixRequests,
  type FolderSizePrefixRequestState,
} from "../../state/requestLifecycleStore.js";
import { userActionErrorMessage } from "../state/appErrorState.js";

let nextFolderSizeRequestId = 1;

export interface FolderSizeActionRunnerOptions {
  api: Pick<BuckyApi, "calculateFolderSize">;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface FolderSizeActions {
  calculateFolderSize(rows: ObjectRow | readonly ObjectRow[], source?: DialogSource): Promise<void>;
}

export function createFolderSizeActionRunner({
  api,
  latestActiveTab,
  setObjectPage,
}: FolderSizeActionRunnerOptions): FolderSizeActions {
  async function calculateFolderSize(
    rows: ObjectRow | readonly ObjectRow[],
    source?: DialogSource,
  ): Promise<void> {
    const sourceSnapshot = source ? { ...source } : dialogSourceFromTab(latestActiveTab());
    if (!sourceSnapshot || !isActiveDialogSource(latestActiveTab(), sourceSnapshot)) {
      return;
    }
    const prefixRows = deduplicatedPrefixRows("id" in rows ? [rows] : rows);
    const rowsToStart = prefixRows.filter(
      (row) => !findPrefixRequest(getFolderSizePrefixRequests(), row, sourceSnapshot),
    );
    if (rowsToStart.length === 0) {
      return;
    }

    const batchId = nextFolderSizeRequestId++;
    const requests = rowsToStart.map<FolderSizePrefixRequestState>((row) => ({
      batchId,
      key: row.key,
      requestId: nextFolderSizeRequestId++,
      rowId: row.id,
      source: sourceSnapshot,
    }));
    setFolderSizePrefixRequests((current) => [...(current ?? []), ...requests]);
    setFolderSizeBatchRequest({
      completedCount: 0,
      prefixCount: requests.length,
      requestId: batchId,
      source: sourceSnapshot,
    });
    setObjectPage((page) => ({
      ...page,
      status: folderSizeProgressMessage(0, requests.length),
    }));

    const outcomes = await Promise.all(
      requests.map(async (request, index) => {
        const row = rowsToStart[index]!;
        try {
          const result = await api.calculateFolderSize({
            connectionId: sourceSnapshot.connectionId,
            bucket: sourceSnapshot.bucket,
            prefix: row.key,
          });
          if (!isLatestPrefixRequest(request)) {
            return { kind: "stale" } as const;
          }
          if (isActiveDialogSource(latestActiveTab(), sourceSnapshot)) {
            setObjectPage((page) => ({
              ...page,
              rows: page.rows.map((candidate) =>
                candidate.id === row.id && candidate.type === "prefix" && candidate.key === row.key
                  ? { ...candidate, size: result.totalBytes }
                  : candidate,
              ),
            }));
          }
          return { kind: "success" } as const;
        } catch (error) {
          return isLatestPrefixRequest(request)
            ? ({ error, kind: "error" } as const)
            : ({ kind: "stale" } as const);
        } finally {
          completePrefixRequest(request, latestActiveTab, setObjectPage);
        }
      }),
    );

    if (getFolderSizeBatchRequest()?.requestId !== batchId) {
      return;
    }
    setFolderSizeBatchRequest(undefined);
    if (!isActiveDialogSource(latestActiveTab(), sourceSnapshot)) {
      return;
    }
    const failures = outcomes.filter(
      (outcome): outcome is Extract<(typeof outcomes)[number], { kind: "error" }> =>
        outcome.kind === "error",
    );
    const successCount = outcomes.filter((outcome) => outcome.kind === "success").length;
    setObjectPage((page) => ({
      ...page,
      status: folderSizeCompletionMessage(successCount, requests.length, failures),
    }));
  }

  return { calculateFolderSize };
}

function deduplicatedPrefixRows(rows: readonly ObjectRow[]): ObjectRow[] {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const identity = `${row.id}\u0000${row.key}`;
    if (row.type !== "prefix" || seen.has(identity)) {
      return [];
    }
    seen.add(identity);
    return [{ ...row }];
  });
}

function findPrefixRequest(
  requests: readonly FolderSizePrefixRequestState[],
  row: Pick<ObjectRow, "id" | "key">,
  source: DialogSource,
): FolderSizePrefixRequestState | undefined {
  return requests.find(
    (request) =>
      request.rowId === row.id &&
      request.key === row.key &&
      sameDialogSource(request.source, source),
  );
}

function isLatestPrefixRequest(request: FolderSizePrefixRequestState): boolean {
  return (
    findPrefixRequest(
      getFolderSizePrefixRequests(),
      { id: request.rowId, key: request.key },
      request.source,
    )?.requestId === request.requestId
  );
}

function completePrefixRequest(
  request: FolderSizePrefixRequestState,
  latestActiveTab: () => BrowseTabState | undefined,
  setObjectPage: (update: ObjectPageUpdater) => void,
): void {
  if (!isLatestPrefixRequest(request)) {
    return;
  }
  setFolderSizePrefixRequests((current) =>
    current?.filter((candidate) => candidate.requestId !== request.requestId),
  );
  const batchRequest = getFolderSizeBatchRequest();
  if (!batchRequest || batchRequest.requestId !== request.batchId) {
    return;
  }
  const completedCount = batchRequest.completedCount + 1;
  setFolderSizeBatchRequest({ ...batchRequest, completedCount });
  if (isActiveDialogSource(latestActiveTab(), request.source)) {
    setObjectPage((page) => ({
      ...page,
      status: folderSizeProgressMessage(completedCount, batchRequest.prefixCount),
    }));
  }
}

function folderSizeProgressMessage(completedCount: number, prefixCount: number): string {
  return `Calculating folder sizes: ${completedCount} of ${prefixCount} complete.`;
}

function folderSizeCompletionMessage(
  successCount: number,
  prefixCount: number,
  failures: readonly { error: unknown }[],
): string {
  if (failures.length === 0) {
    return successCount === 1
      ? "Calculated 1 folder size."
      : `Calculated ${successCount} folder sizes.`;
  }
  const reason = userActionErrorMessage(failures[0]!.error);
  if (successCount === 0) {
    const subject = prefixCount === 1 ? "1 prefix" : `${prefixCount} prefixes`;
    return `Folder size calculation failed for ${subject}: ${reason}`;
  }
  return `Calculated ${successCount} of ${prefixCount} folder sizes; ${failures.length} failed: ${reason}`;
}
