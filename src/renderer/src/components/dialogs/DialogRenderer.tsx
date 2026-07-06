import type { ReactElement } from "react";
import { connectionSelectionSourceFromTab } from "../../utils/appHelpers.js";
import { useDialogState } from "../../state/dialogStore.js";
import {
  useRendererActiveTab,
  useRendererImportAvailable,
} from "../../state/rendererSnapshotStore.js";
import { DialogContent } from "./DialogContent.js";
import { DialogFrame } from "./DialogFrame.js";
import type { DialogRendererContentProps, DialogRendererProps } from "./DialogRenderer.types.js";

export type {
  ActiveDialogState,
  ConnectionDialogContentProps,
  DialogRendererContentProps,
  DialogRendererProps,
  LoadDialogContentProps,
  ObjectDialogContentProps,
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
  return (
    <DialogFrame dialog={dialog} setDialog={setDialog}>
      <DialogContent dialog={dialog} props={contentProps} />
    </DialogFrame>
  );
}
