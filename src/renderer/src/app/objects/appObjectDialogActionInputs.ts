import type { useMetadataActions } from "../../components/dialogs/useMetadataActions.js";
import type { usePresignActions } from "../../components/dialogs/usePresignActions.js";
import type { useTagActions } from "../../components/dialogs/useTagActions.js";
import { getDialogState } from "../../state/dialogStore.js";
import type { AppObjectOperationActionsOptions } from "./appObjectOperationActionTypes.js";

type PresignActionsOptions = Parameters<typeof usePresignActions>[0];
type TagActionsOptions = Parameters<typeof useTagActions>[0];
type MetadataActionsOptions = Parameters<typeof useMetadataActions>[0];

export function buildOperationPresignOptions({
  api,
  setters,
  snapshotActions,
}: AppObjectOperationActionsOptions): PresignActionsOptions {
  return {
    api,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestDialog: getDialogState,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}

export function buildOperationTagOptions({
  api,
  setters,
  snapshotActions,
}: AppObjectOperationActionsOptions): TagActionsOptions {
  return {
    api,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestDialog: getDialogState,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}

export function buildOperationMetadataOptions({
  api,
  setters,
  snapshotActions,
}: AppObjectOperationActionsOptions): MetadataActionsOptions {
  return {
    api,
    latestActiveTab: snapshotActions.latestActiveTab,
    latestDialog: getDialogState,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}
