export interface UploadDropPayload {
  files: File[];
  items: DataTransferItem[];
}

export interface UploadDropDataTransfer {
  files: ArrayLike<File> | Iterable<File>;
  items?: ArrayLike<DataTransferItem> | Iterable<DataTransferItem> | null;
}

export type UploadDragOverPlan =
  | { kind: "noop"; preventDefault: false }
  | { dropEffect: "copy"; kind: "show-drag-feedback"; preventDefault: true };

export type UploadDragLeavePlan = { kind: "clear-drag-feedback" } | { kind: "noop" };

export type UploadDropPlan =
  | { kind: "noop"; preventDefault: false }
  | { kind: "inspect-dropped-paths"; payload: UploadDropPayload; preventDefault: true };

export function hasUploadDragPayload(types: readonly string[]): boolean {
  return types.includes("Files");
}

export function uploadDragOverPlan({
  hasUploadTarget,
  types,
}: {
  hasUploadTarget: boolean;
  types: readonly string[];
}): UploadDragOverPlan {
  return hasUploadTarget && hasUploadDragPayload(types)
    ? { dropEffect: "copy", kind: "show-drag-feedback", preventDefault: true }
    : { kind: "noop", preventDefault: false };
}

export function isUploadDragLeaveInside(
  currentTarget: EventTarget | null,
  relatedTarget: EventTarget | null,
): boolean {
  return (
    currentTarget instanceof Node &&
    relatedTarget instanceof Node &&
    currentTarget.contains(relatedTarget)
  );
}

export function uploadDragLeavePlan(
  currentTarget: EventTarget | null,
  relatedTarget: EventTarget | null,
): UploadDragLeavePlan {
  return isUploadDragLeaveInside(currentTarget, relatedTarget)
    ? { kind: "noop" }
    : { kind: "clear-drag-feedback" };
}

export function droppedUploadPayload(dataTransfer: UploadDropDataTransfer): UploadDropPayload {
  return {
    files: Array.from(dataTransfer.files),
    items: dataTransfer.items ? Array.from(dataTransfer.items) : [],
  };
}

export function uploadDropPlan({
  dataTransfer,
  hasUploadTarget,
}: {
  dataTransfer: UploadDropDataTransfer & { types: readonly string[] };
  hasUploadTarget: boolean;
}): UploadDropPlan {
  return hasUploadTarget && hasUploadDragPayload(dataTransfer.types)
    ? {
        kind: "inspect-dropped-paths",
        payload: droppedUploadPayload(dataTransfer),
        preventDefault: true,
      }
    : { kind: "noop", preventDefault: false };
}
