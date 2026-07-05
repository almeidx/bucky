import { objectPageStore, type ObjectPageUpdater } from "./objectPageStoreCore.js";

export function resetObjectPage(): void {
  objectPageStore.actions.resetObjectPage();
}

export function setObjectPage(update: ObjectPageUpdater): void {
  objectPageStore.actions.setObjectPage(update);
}
