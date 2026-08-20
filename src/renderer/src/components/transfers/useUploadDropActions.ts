import type { DragEvent } from "react";
import type { BrowseTabState, LocalUploadEntry } from "../../../../shared/types.js";
import { dialogSourceFromTab } from "../../state/dialogSourceFactories.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import { uploadDragLeavePlan, uploadDragOverPlan, uploadDropPlan } from "./uploadDropState.js";
import { createUploadDropRunner, type UploadDropApi } from "./uploadDropRunner.js";

interface UploadDropActionsOptions {
  latestActiveTab(): BrowseTabState | undefined;
  api: UploadDropApi;
  requestUpload(entries?: LocalUploadEntry[], source?: DialogSource): Promise<void>;
  setDraggingUpload(update: boolean): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface UploadDropActions {
  handleUploadDragLeave(event: DragEvent<HTMLElement>): void;
  handleUploadDragOver(event: DragEvent<HTMLElement>): void;
  handleUploadDrop(event: DragEvent<HTMLElement>): void;
}

export function useUploadDropActions({
  latestActiveTab,
  api,
  requestUpload,
  setDraggingUpload,
  setObjectPage,
}: UploadDropActionsOptions): UploadDropActions {
  const dropRunner = createUploadDropRunner({
    api,
    requestUpload,
    setObjectPage,
  });

  function handleUploadDragOver(event: DragEvent<HTMLElement>): void {
    const plan = uploadDragOverPlan({
      hasUploadTarget: Boolean(dialogSourceFromTab(latestActiveTab())),
      types: event.dataTransfer.types,
    });
    if (plan.kind !== "show-drag-feedback") {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = plan.dropEffect;
    setDraggingUpload(true);
  }

  function handleUploadDragLeave(event: DragEvent<HTMLElement>): void {
    const plan = uploadDragLeavePlan(event.currentTarget, event.relatedTarget);
    if (plan.kind !== "clear-drag-feedback") {
      return;
    }
    setDraggingUpload(false);
  }

  function handleUploadDrop(event: DragEvent<HTMLElement>): void {
    const source = dialogSourceFromTab(latestActiveTab());
    const plan = uploadDropPlan({
      dataTransfer: event.dataTransfer,
      hasUploadTarget: Boolean(source),
    });
    if (plan.kind !== "inspect-dropped-paths" || !source) {
      return;
    }
    event.preventDefault();
    setDraggingUpload(false);
    void dropRunner.inspectDroppedUpload(plan.payload, source);
  }

  return { handleUploadDragLeave, handleUploadDragOver, handleUploadDrop };
}
