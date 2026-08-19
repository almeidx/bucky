import {
  appUiStore,
  type BooleanUpdater,
  type OptionalConnectionUpdater,
  type OptionalOpeningBucketUpdater,
  type OptionalStringUpdater,
} from "./appUiStoreCore.js";

export function resetAppUi(): void {
  appUiStore.actions.resetAppUi();
}

export function setDraggingUpload(update: BooleanUpdater): void {
  appUiStore.actions.setDraggingUpload(update);
}

export function setOpeningBucket(update: OptionalOpeningBucketUpdater): void {
  appUiStore.actions.setOpeningBucket(update);
}

export function setStartupError(update: OptionalStringUpdater): void {
  appUiStore.actions.setStartupError(update);
}

export function setSwitchingConnectionId(update: OptionalConnectionUpdater): void {
  appUiStore.actions.setSwitchingConnectionId(update);
}

export function setTestingConnectionId(update: OptionalConnectionUpdater): void {
  appUiStore.actions.setTestingConnectionId(update);
}
