import { useContextMenuActions } from "../../components/menus/useContextMenuActions.js";
import {
  closeBucketContextMenu,
  closeContextMenu,
  closeContextMenus,
} from "../../state/contextMenuStore.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";

type ContextMenuActionsOptions = Parameters<typeof useContextMenuActions>[0];

export function buildDomainContextMenuActionsOptions({
  store,
}: AppControllerDomainActionsOptions): ContextMenuActionsOptions {
  return {
    closeBucketContextMenu,
    closeContextMenu,
    closeContextMenus,
    latestActiveTab: store.latestActiveTab,
    setObjectPage: store.setObjectPage,
  };
}
