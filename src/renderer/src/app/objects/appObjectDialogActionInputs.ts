import type { useMetadataActions } from "../../components/dialogs/useMetadataActions.js";
import type { usePresignActions } from "../../components/dialogs/usePresignActions.js";
import type { useTagActions } from "../../components/dialogs/useTagActions.js";
import type { AppObjectOperationActionsOptions } from "./appObjectOperationActionTypes.js";

type PresignActionsOptions = Parameters<typeof usePresignActions>[0];
type TagActionsOptions = Parameters<typeof useTagActions>[0];
type MetadataActionsOptions = Parameters<typeof useMetadataActions>[0];

export function buildOperationPresignOptions({
  api,
  setters,
  snapshotActions,
  state,
}: AppObjectOperationActionsOptions): PresignActionsOptions {
  return {
    api,
    dialog: state.dialog,
    latestActiveTab: snapshotActions.latestActiveTab,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}

export function buildOperationTagOptions({
  api,
  setters,
  snapshotActions,
  state,
}: AppObjectOperationActionsOptions): TagActionsOptions {
  return {
    api,
    dialog: state.dialog,
    latestActiveTab: snapshotActions.latestActiveTab,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}

export function buildOperationMetadataOptions({
  api,
  setters,
  snapshotActions,
  state,
}: AppObjectOperationActionsOptions): MetadataActionsOptions {
  return {
    api,
    dialog: state.dialog,
    latestActiveTab: snapshotActions.latestActiveTab,
    setDialog: setters.setDialog,
    setObjectPage: setters.setObjectPage,
  };
}
