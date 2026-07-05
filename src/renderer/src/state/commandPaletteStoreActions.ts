import { commandPaletteStore } from "./commandPaletteStoreCore.js";

export function openCommandPalette(query?: string): void {
  commandPaletteStore.actions.openCommandPalette(query);
}

export function setCommandPaletteQuery(query: string): void {
  commandPaletteStore.actions.setCommandPaletteQuery(query);
}

export function closeCommandPalette(): void {
  commandPaletteStore.actions.closeCommandPalette();
}

export function completeCommandPaletteAction(): void {
  commandPaletteStore.actions.completeCommandPaletteAction();
}

export function resetCommandPalette(): void {
  commandPaletteStore.actions.resetCommandPalette();
}
