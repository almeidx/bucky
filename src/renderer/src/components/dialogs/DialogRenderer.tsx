import type { ReactElement } from "react";
import { connectionSelectionSourceFromTab } from "../../utils/appHelpers.js";
import { useDialogState } from "../../state/dialogStore.js";
import {
  useRendererActiveTab,
  useRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import { ConfirmationDialogFrame } from "./ConfirmationDialogFrame.js";
import { DialogContent } from "./DialogContent.js";
import { DialogFrame } from "./DialogFrame.js";
import type {
  ActiveDialogState,
  ConfirmationDialogState,
  DialogRendererContentProps,
  DialogRendererProps,
} from "./DialogRenderer.types.js";

export type {
  ActiveDialogState,
  ConnectionDialogContentProps,
  DialogRendererContentProps,
  DialogRendererProps,
  LoadDialogContentProps,
  ObjectDialogContentProps,
  ConfirmationDialogState,
  StandardDialogState,
  TransferDialogContentProps,
} from "./DialogRenderer.types.js";

export function DialogRenderer(props: DialogRendererProps): ReactElement | null {
  const { setDialog } = props;
  const activeTab = useRendererActiveTab();
  const dialog = useDialogState();
  const importAvailable = useRendererImportAvailable();
  if (dialog.kind === "none") {
    return null;
  }
  const contentProps: DialogRendererContentProps = {
    ...props,
    connectionRemovalSource: connectionSelectionSourceFromTab(activeTab),
    importAvailable,
  };
  const content = <DialogContent dialog={dialog} props={contentProps} />;

  if (isConfirmationDialog(dialog)) {
    return (
      <ConfirmationDialogFrame dialog={dialog} setDialog={setDialog}>
        {content}
      </ConfirmationDialogFrame>
    );
  }

  return (
    <DialogFrame dialog={dialog} setDialog={setDialog}>
      {content}
    </DialogFrame>
  );
}

function isConfirmationDialog(dialog: ActiveDialogState): dialog is ConfirmationDialogState {
  return (
    dialog.kind === "confirm-delete" ||
    dialog.kind === "confirm-delete-bucket" ||
    dialog.kind === "confirm-remove-connection"
  );
}
