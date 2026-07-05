import { createStore } from "@tanstack/react-store";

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
