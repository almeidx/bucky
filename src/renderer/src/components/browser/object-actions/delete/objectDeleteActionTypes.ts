import type { BuckyApi } from "../../../../../../preload/api.js";
import type {
  BrowseTabState,
  HeadObjectDetails,
  ObjectRow,
} from "../../../../../../shared/types.js";
import type { DialogSource } from "../../../../state/dialogSources.js";
import type { DialogState, DialogStateUpdater } from "../../../../state/dialogStore.js";
import type { ObjectPageUpdater } from "../../../../state/objectPageStore.js";
import type { OptimisticDeleteActions } from "./optimisticDeleteActionRunner.js";

export type ObjectDeleteApi = Pick<BuckyApi, "bucketVersioning" | "startDelete">;

export interface ObjectDeleteActions {
  confirmDelete(): Promise<void>;
  requestDelete(rows?: ObjectRow[], source?: DialogSource): Promise<void>;
}

export interface ObjectDeleteActionsOptions {
  activeTab?: BrowseTabState;
  api: ObjectDeleteApi;
  inspector?: HeadObjectDetails;
  latestDialog(): DialogState;
  selectedRows: ObjectRow[];
  applyOptimisticDelete: OptimisticDeleteActions["applyOptimisticDelete"];
  latestActiveTab(): BrowseTabState | undefined;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
}
