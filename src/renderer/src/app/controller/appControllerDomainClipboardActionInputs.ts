import { useClipboardActions } from "../../commands/useClipboardActions.js";
import type { AppControllerDomainActionsOptions } from "./appControllerDomainActionTypes.js";

type ClipboardActionsOptions = Parameters<typeof useClipboardActions>[0];

export function buildDomainClipboardActionsOptions({
  store,
}: AppControllerDomainActionsOptions): ClipboardActionsOptions {
  return {
    latestActiveTab: store.latestActiveTab,
    setObjectPage: store.setObjectPage,
  };
}
