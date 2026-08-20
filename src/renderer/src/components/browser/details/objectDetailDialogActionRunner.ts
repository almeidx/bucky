import type { BrowseTabState, PreviewResult } from "../../../../../shared/types.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import { dialogSourceFromTab } from "../../../state/dialogSourceFactories.js";
import type { DialogStateUpdater } from "../../../state/dialogStore.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../../../state/objectPageStore.js";
import {
  buildObjectDetailDialogState,
  objectDetailDialogIncludesTags,
  objectDetailDialogStaleStatus,
  type ObjectDetailDialogKind,
} from "./objectDetailDialogState.js";
import type { LoadObjectDetailsForLocation } from "./objectDetailsTypes.js";

export interface ObjectDetailDialogActions {
  openMetadataDialog(key: string): Promise<void>;
  openPresignDialog(key: string): Promise<void>;
  openTagsDialog(key: string): Promise<void>;
}

export interface ObjectDetailDialogActionRunnerOptions {
  activeTab?: BrowseTabState;
  latestActiveTab(): BrowseTabState | undefined;
  loadObjectDetailsForLocation: LoadObjectDetailsForLocation;
  setDialog(update: DialogStateUpdater): void;
  setObjectPage(update: ObjectPageUpdater): void;
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void;
}

export function createObjectDetailDialogActions({
  activeTab,
  latestActiveTab,
  loadObjectDetailsForLocation,
  setDialog,
  setObjectPage,
  setPreview,
}: ObjectDetailDialogActionRunnerOptions): ObjectDetailDialogActions {
  async function openObjectDetailDialog(kind: ObjectDetailDialogKind, key: string): Promise<void> {
    const source = dialogSourceFromTab(activeTab);
    if (!source) {
      return;
    }
    const details = await loadObjectDetailsForLocation(
      source.connectionId,
      source.bucket,
      key,
      objectDetailDialogIncludesTags(kind),
      source,
    );
    if (!details) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        setObjectPage((current) => ({
          ...current,
          status: objectDetailDialogStaleStatus(kind),
        }));
      }
      return;
    }
    setPreview(undefined);
    setDialog(buildObjectDetailDialogState(kind, source, details));
  }

  async function openTagsDialog(key: string): Promise<void> {
    await openObjectDetailDialog("tags", key);
  }

  async function openMetadataDialog(key: string): Promise<void> {
    await openObjectDetailDialog("metadata", key);
  }

  async function openPresignDialog(key: string): Promise<void> {
    await openObjectDetailDialog("presign", key);
  }

  return {
    openMetadataDialog,
    openPresignDialog,
    openTagsDialog,
  };
}
