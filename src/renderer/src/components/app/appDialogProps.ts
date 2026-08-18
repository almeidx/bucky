import type { ComponentProps } from "react";
import type { DialogRenderer } from "../dialogs/DialogRenderer.js";

type DialogRendererProps = ComponentProps<typeof DialogRenderer>;

type DialogActionProps = Pick<
  DialogRendererProps,
  | "saveConnection"
  | "confirmDelete"
  | "confirmCreateObject"
  | "confirmRename"
  | "confirmTags"
  | "confirmMetadata"
  | "confirmPresign"
  | "chooseDownloadFileDestination"
  | "chooseDownloadDestination"
  | "confirmDownload"
  | "confirmUpload"
  | "confirmLoadAll"
  | "confirmRowSoftCeiling"
  | "confirmRegionAdoption"
  | "confirmRemoveConnection"
  | "confirmDeleteBucket"
  | "importCandidate"
  | "loadImportCandidates"
  | "saveManualBucket"
  | "testConnection"
>;

interface AppDialogActions extends DialogActionProps {
  copyText(label: string, value: string): void | Promise<void>;
}

interface AppDialogPropsOptions {
  actions: AppDialogActions;
  setDialog: DialogRendererProps["setDialog"];
}

const IMPORT_UNAVAILABLE_MESSAGE =
  "AWS CLI and rclone import files are unreadable or absent in this runtime.";

export function buildAppDialogProps({
  actions,
  setDialog,
}: AppDialogPropsOptions): DialogRendererProps {
  const { copyText, ...dialogActions } = actions;
  return {
    ...dialogActions,
    importUnavailableMessage: IMPORT_UNAVAILABLE_MESSAGE,
    setDialog,
    copyPresignedUrl: (url) => void copyText("Copy presigned URL", url),
  };
}
