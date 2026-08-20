import type { BrowseTabState, ObjectRow } from "../../../shared/types.js";
import { dialogSourceFromTab } from "../state/dialogSourceFactories.js";
import type { CopyContextSource, DialogSource } from "../state/dialogSources.js";
import { useInspectorDetails } from "../state/objectDetailsStore.js";
import type { ObjectPageUpdater } from "../state/objectPageStore.js";
import { useActiveObjectSelection } from "../state/objectSelectionStoreSelectors.js";
import { copySelectionLabel, copySelectionText, type CopySelectionKind } from "./clipboardState.js";
import { createClipboardWriteAction } from "./clipboardWriteAction.js";

interface ClipboardActionsOptions {
  latestActiveTab(): BrowseTabState | undefined;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface ClipboardActions {
  copyBucketName(): Promise<void>;
  copyInspectorRawKey(): Promise<void>;
  copyInspectorS3Uri(): Promise<void>;
  copySelection(kind: CopySelectionKind, rows?: ObjectRow[], source?: DialogSource): Promise<void>;
  copyText(label: string, text: string, source?: CopyContextSource): Promise<void>;
}

export function useClipboardActions({
  latestActiveTab,
  setObjectPage,
}: ClipboardActionsOptions): ClipboardActions {
  const { activeTab, selectedRows } = useActiveObjectSelection();
  const inspector = useInspectorDetails();
  const copyText = createClipboardWriteAction({ latestActiveTab, setObjectPage });

  async function copySelection(
    kind: CopySelectionKind,
    rows = selectedRows,
    source = dialogSourceFromTab(activeTab),
  ): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    await copyText(copySelectionLabel(kind), copySelectionText(kind, rows, source), source);
  }

  async function copyBucketName(): Promise<void> {
    const source = dialogSourceFromTab(activeTab);
    const bucket = source?.bucket;
    if (bucket) {
      await copyText("Copy bucket name", bucket, source);
    }
  }

  async function copyInspectorRawKey(): Promise<void> {
    const source = dialogSourceFromTab(activeTab);
    if (inspector?.key) {
      await copyText("Copy raw key", inspector.key, source);
    }
  }

  async function copyInspectorS3Uri(): Promise<void> {
    const source = dialogSourceFromTab(activeTab);
    if (inspector?.s3Uri) {
      await copyText("Copy S3 URI", inspector.s3Uri, source);
    }
  }

  return {
    copyBucketName,
    copyInspectorRawKey,
    copyInspectorS3Uri,
    copySelection,
    copyText,
  };
}
