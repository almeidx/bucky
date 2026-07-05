import type { ReactElement } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { ActiveDialogState, DialogRendererProps } from "./DialogRenderer.types.js";
import { RowCeilingDialog } from "./RowCeilingDialog.js";

type RowCeilingDialogState = Extract<ActiveDialogState, { kind: "row-ceiling" }>;

interface RowCeilingDialogAdapterProps {
  dialog: RowCeilingDialogState;
  setDialog(value: DialogStateUpdater): void;
  confirmRowSoftCeiling: DialogRendererProps["confirmRowSoftCeiling"];
}

export function RowCeilingDialogAdapter({
  dialog,
  setDialog,
  confirmRowSoftCeiling,
}: RowCeilingDialogAdapterProps): ReactElement {
  return (
    <RowCeilingDialog
      dialog={dialog}
      confirmRowCeiling={confirmRowSoftCeiling}
      onNextCeilingChange={(nextCeiling) =>
        setDialog((current) =>
          current.kind === "row-ceiling" &&
          current.ceiling === dialog.ceiling &&
          current.loadedCount === dialog.loadedCount
            ? { ...current, nextCeiling }
            : current,
        )
      }
      onStop={() => setDialog({ kind: "none" })}
    />
  );
}
