import { useSelector } from "@tanstack/react-store";
import { commandPaletteStore, type CommandPaletteState } from "./commandPaletteStoreCore.js";

export function useCommandPaletteState(): CommandPaletteState {
  return useSelector(commandPaletteStore);
}

export function useCommandPaletteOpen(): boolean {
  return useSelector(commandPaletteStore, (state) => state.open);
}

export function useCommandPaletteQuery(): string {
  return useSelector(commandPaletteStore, (state) => state.query);
}

export function useCommandPaletteQuerySeeded(): boolean {
  return useSelector(commandPaletteStore, (state) => state.querySeeded);
}
