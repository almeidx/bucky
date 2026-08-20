import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";

export interface FolderSizeActionRunnerOptions {
  activeTab?: BrowseTabState;
  api: Pick<BuckyApi, "calculateFolderSize">;
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface FolderSizeActions {
  calculateFolderSize(row: ObjectRow): Promise<void>;
}

export function createFolderSizeActionRunner({
  activeTab,
  api,
  latestActiveTab,
  setObjectPage,
}: FolderSizeActionRunnerOptions): FolderSizeActions {
  async function calculateFolderSize(row: ObjectRow): Promise<void> {
    const source = dialogSourceFromTab(activeTab);
    if (!source || row.type !== "prefix") {
      return;
    }
    try {
      const result = await api.calculateFolderSize({
        connectionId: source.connectionId,
        bucket: source.bucket,
        prefix: row.key,
      });
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        return;
      }
      setObjectPage((page) => ({
        ...page,
        rows: page.rows.map((candidate) =>
          candidate.id === row.id && candidate.type === "prefix" && candidate.key === row.key
            ? { ...candidate, size: result.totalBytes }
            : candidate,
        ),
      }));
    } catch (error) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        return;
      }
      setObjectPage((page) => ({
        ...page,
        status: `Calculate folder size failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  return { calculateFolderSize };
}
