import { useClipboardActions, type ClipboardActions } from "../../commands/useClipboardActions.js";
import {
  useContextMenuActions,
  type ContextMenuActions,
} from "../../components/menus/useContextMenuActions.js";
import { buildDomainBucketActionsOptions } from "./appControllerDomainBucketActionInputs.js";
import { buildDomainClipboardActionsOptions } from "./appControllerDomainClipboardActionInputs.js";
import { buildDomainConnectionActionsOptions } from "./appControllerDomainConnectionActionInputs.js";
import { buildDomainContextMenuActionsOptions } from "./appControllerDomainContextMenuActionInputs.js";
import { buildDomainObjectActionsOptions } from "./appControllerDomainObjectActionInputs.js";
import { buildDomainTransferActionsOptions } from "./appControllerDomainTransferActionInputs.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";
import type { AppObjectActions } from "../objects/appObjectActionTypes.js";
import { useAppBucketActions, type AppBucketActions } from "../buckets/useAppBucketActions.js";
import {
  useAppConnectionActions,
  type AppConnectionActions,
} from "../connections/useAppConnectionActions.js";
import { useAppObjectActions } from "../objects/useAppObjectActions.js";
import {
  useAppTransferActions,
  type AppTransferActions,
} from "../transfers/useAppTransferActions.js";

export interface AppControllerDomainActions {
  bucketActions: AppBucketActions;
  clipboardActions: ClipboardActions;
  connectionActions: AppConnectionActions;
  contextMenuActions: ContextMenuActions;
  objectActions: AppObjectActions;
  transferActions: AppTransferActions;
}

export function useAppControllerDomainActions({
  api,
  browserActions,
  browserRequests,
  chromeActions,
  store,
}: AppControllerDomainActionsOptions): AppControllerDomainActions {
  const options = { api, browserActions, browserRequests, chromeActions, store };
  const transferActions = useAppTransferActions(buildDomainTransferActionsOptions(options));
  const clipboardActions = useClipboardActions(buildDomainClipboardActionsOptions(options));
  const contextMenuActions = useContextMenuActions(buildDomainContextMenuActionsOptions(options));
  const bucketActions = useAppBucketActions(buildDomainBucketActionsOptions(options));
  const connectionActions = useAppConnectionActions(buildDomainConnectionActionsOptions(options));
  const objectActions = useAppObjectActions(
    buildDomainObjectActionsOptions(options, clipboardActions, transferActions),
  );

  return {
    bucketActions,
    clipboardActions,
    connectionActions,
    contextMenuActions,
    objectActions,
    transferActions,
  };
}
