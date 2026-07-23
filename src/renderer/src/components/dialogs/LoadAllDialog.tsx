import { ListFilter } from "lucide-react";
import { type ReactElement } from "react";
import { formatCount } from "../../../../shared/model.js";
import { Button } from "#components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";

export type LoadAllReason = "filter" | "manual" | "sort";

export function LoadAllDialog({
  estimateMessage,
  filterText,
  loadedCount,
  reason,
  confirmLoadAll,
}: {
  estimateMessage: string;
  filterText: string;
  loadedCount: number;
  reason: LoadAllReason;
  confirmLoadAll(): void | Promise<void>;
}): ReactElement {
  const confirmLabel = loadAllConfirmLabel(reason);
  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{loadAllDialogTitle(reason)}</DialogTitle>
        <DialogDescription>
          {formatCount(loadedCount)} rows are loaded, and this prefix may contain more.{" "}
          {estimateMessage}
          {filterText && (
            <>
              {" "}
              Current filter: <strong>{filterText}</strong>
            </>
          )}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button
          aria-label={confirmLabel}
          onClick={() => void confirmLoadAll()}
          type="button"
          variant="outline"
        >
          <ListFilter data-icon="inline-start" />
          {confirmLabel}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function loadAllDialogTitle(reason: LoadAllReason): string {
  if (reason === "filter") {
    return "Load All and Filter";
  }
  if (reason === "sort") {
    return "Load All and Sort";
  }
  return "Load All Rows";
}

function loadAllConfirmLabel(reason: LoadAllReason): string {
  if (reason === "filter") {
    return "Load all and filter";
  }
  if (reason === "sort") {
    return "Load all and sort";
  }
  return "Load all rows";
}
