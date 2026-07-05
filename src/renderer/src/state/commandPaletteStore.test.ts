import { afterEach, describe, expect, it } from "vitest";
import {
  closeCommandPalette,
  commandPaletteStore,
  completeCommandPaletteAction,
  openCommandPalette,
  resetCommandPalette,
  setCommandPaletteQuery,
} from "./commandPaletteStore.js";

describe("commandPaletteStore", () => {
  afterEach(() => {
    resetCommandPalette();
  });

  it("opens with optional seeded query state", () => {
    openCommandPalette();

    expect(commandPaletteStore.state).toEqual({
      open: true,
      query: "",
      querySeeded: false,
    });

    openCommandPalette("bucket:logs");

    expect(commandPaletteStore.state).toEqual({
      open: true,
      query: "bucket:logs",
      querySeeded: true,
    });
  });

  it("marks typed queries as unseeded", () => {
    openCommandPalette("bucket:logs");

    setCommandPaletteQuery("manifest");

    expect(commandPaletteStore.state).toEqual({
      open: true,
      query: "manifest",
      querySeeded: false,
    });
  });

  it("closes without clearing the query", () => {
    openCommandPalette("bucket:logs");
    setCommandPaletteQuery("manifest");

    closeCommandPalette();

    expect(commandPaletteStore.state).toEqual({
      open: false,
      query: "manifest",
      querySeeded: false,
    });
  });

  it("resets after command completion", () => {
    openCommandPalette("bucket:logs");
    setCommandPaletteQuery("manifest");

    completeCommandPaletteAction();

    expect(commandPaletteStore.state).toEqual({
      open: false,
      query: "",
      querySeeded: false,
    });
  });
});
