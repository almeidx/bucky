import type {
  DeleteObjectOutcome,
  NormalizedError,
  OperationDetail,
  RenamePlanItem,
} from "../../shared/types.js";

export type RenameOperationVerb = "copy" | "move";

export function renameDestinationCheckCanceledDetail(item: RenamePlanItem): OperationDetail {
  return renameItemDetail(item, {
    message: "Canceled before destination conflict check finished.",
    status: "canceled",
  });
}

export function renameDestinationCheckFailedDetail(
  item: RenamePlanItem,
  operationVerb: RenameOperationVerb,
  error: NormalizedError,
): OperationDetail {
  return renameItemDetail(item, {
    error,
    message: `Could not check destination before ${operationVerb}: ${error.message}`,
    status: "failed",
  });
}

export function renameDestinationExistsSkippedDetail(item: RenamePlanItem): OperationDetail {
  return renameItemDetail(item, {
    message: "Destination already exists; original was left untouched.",
    status: "skipped",
  });
}

export function renameDestinationExistsCanceledDetail(
  item: RenamePlanItem,
  operationVerb: RenameOperationVerb,
): OperationDetail {
  return renameItemDetail(item, {
    message: `Destination already exists; ${operationVerb} canceled before copy.`,
    status: "canceled",
  });
}

export function renameCopyCanceledDetail(item: RenamePlanItem): OperationDetail {
  return renameItemDetail(item, {
    message: "Cancel requested before move finished; original was left untouched.",
    status: "canceled",
  });
}

export function renameCopyFailedDetail(
  item: RenamePlanItem,
  error: NormalizedError,
  copiedDestination: boolean,
): OperationDetail {
  return renameItemDetail(item, {
    error,
    message: copiedDestination
      ? `Copied destination, but original delete failed: ${error.message}`
      : error.message,
    status: "failed",
  });
}

export function renameCanceledAfterCopyDetail(item: RenamePlanItem): OperationDetail {
  return renameItemDetail(item, {
    message: "Cancel requested after destination copy; original was left untouched.",
    status: "canceled",
  });
}

export function renameDeleteOutcomeFailedDetail(
  item: RenamePlanItem,
  deleteOutcome: DeleteObjectOutcome,
): OperationDetail {
  return renameItemDetail(item, {
    error: deleteOutcome.error,
    message: `Copied destination, but original delete failed: ${deleteOutcome.message}`,
    status: "failed",
  });
}

export function renameSucceededDetail(item: RenamePlanItem): OperationDetail {
  return renameItemDetail(item, {
    message: item.deleteOriginalAfterCopy
      ? "Copied destination, then deleted original."
      : "Copied destination; original left untouched.",
    status: "succeeded",
  });
}

function renameItemDetail(
  item: RenamePlanItem,
  input: Pick<OperationDetail, "message" | "status"> & { error?: NormalizedError },
): OperationDetail {
  return {
    key: item.sourceKey,
    targetKey: item.destinationKey,
    status: input.status,
    message: input.message,
    ...(input.error === undefined ? {} : { error: input.error }),
  };
}
