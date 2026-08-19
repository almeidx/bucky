import { createStore, useSelector } from "@tanstack/react-store";

export interface CommandPaletteState {
  open: boolean;
  query: string;
  querySeeded: boolean;
}

export const INITIAL_COMMAND_PALETTE_STATE: CommandPaletteState = {
  open: false,
  query: "",
  querySeeded: false,
};

export const commandPaletteStore = createStore(INITIAL_COMMAND_PALETTE_STATE, (store) => ({
  openCommandPalette(query = ""): void {
    store.setState(() => ({
      open: true,
      query,
      querySeeded: Boolean(query),
    }));
  },
  setCommandPaletteQuery(query: string): void {
    store.setState((state) => ({
      ...state,
      query,
      querySeeded: false,
    }));
  },
  closeCommandPalette(): void {
    store.setState((state) => ({
      ...state,
      open: false,
      querySeeded: false,
    }));
  },
  completeCommandPaletteAction(): void {
    store.setState(() => INITIAL_COMMAND_PALETTE_STATE);
  },
  resetCommandPalette(): void {
    store.setState(() => INITIAL_COMMAND_PALETTE_STATE);
  },
}));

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
