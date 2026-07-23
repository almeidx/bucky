import type { InspectorPanelActions } from "../../components/browser/details/useInspectorPanelActions.js";
import type { ObjectDetailsActions } from "../../components/browser/details/useObjectDetailsActions.js";
import type { ClipboardActions } from "../../commands/useClipboardActions.js";
import type { TransferActions } from "../../components/transfers/useTransferActions.js";
import type {
  AppObjectOperationActions,
  AppObjectOperationActionsOptions,
} from "./appObjectOperationActionTypes.js";

export interface AppObjectActionsOptions extends Omit<
  AppObjectOperationActionsOptions,
  "objectDetailsActions" | "state"
> {
  clipboardActions: Pick<
    ClipboardActions,
    "copyBucketName" | "copyInspectorRawKey" | "copyInspectorS3Uri" | "copySelection"
  >;
  objectDetailsActions: AppObjectOperationActionsOptions["objectDetailsActions"] &
    Pick<
      ObjectDetailsActions,
      | "loadInspector"
      | "openMetadataDialog"
      | "openPresignDialog"
      | "openTagsDialog"
      | "previewObject"
    >;
  requestDownload: TransferActions["requestDownload"];
}

export interface AppObjectActions extends AppObjectOperationActions {
  inspectorPanelActions: InspectorPanelActions;
}
