import type { ReactElement } from "react";
import { connectionSelectionSourceFromTab } from "../../state/dialogSourceFactories.js";
import { useDialogState } from "../../state/dialogStore.js";
import {
  useRendererActiveTab,
  useRendererImportAvailable,
  useRendererImportAwsReadable,
  useRendererImportRcloneReadable,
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
  const importAwsReadable = useRendererImportAwsReadable();
  const importRcloneReadable = useRendererImportRcloneReadable();
  if (dialog.kind === "none") {
    return null;
  }
  const contentProps: DialogRendererContentProps = {
    ...props,
    connectionRemovalSource: connectionSelectionSourceFromTab(activeTab),
    importAvailable,
    importAwsReadable,
    importRcloneReadable,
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
    dialog.kind === "confirm-remove-connection" ||
    dialog.kind === "region-mismatch"
  );
}
