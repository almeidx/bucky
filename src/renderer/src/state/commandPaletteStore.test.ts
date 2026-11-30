/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
	closeCommandPalette,
	completeCommandPaletteAction,
	openCommandPalette,
	setCommandPaletteQuery,
	useCommandPaletteOpen,
	useCommandPaletteQuery,
	useCommandPaletteQuerySeeded,
} from "./commandPaletteStore.js";

function renderPalette() {
	return renderHook(() => ({
		open: useCommandPaletteOpen(),
		query: useCommandPaletteQuery(),
		querySeeded: useCommandPaletteQuerySeeded(),
	})).result;
}

describe("commandPaletteStore", () => {
	it("opens with optional seeded query state", () => {
		const palette = renderPalette();

		act(() => openCommandPalette());

		expect(palette.current).toEqual({ open: true, query: "", querySeeded: false });

		act(() => openCommandPalette("bucket:logs"));

		expect(palette.current).toEqual({ open: true, query: "bucket:logs", querySeeded: true });
	});

	it("marks typed queries as unseeded", () => {
		const palette = renderPalette();

		act(() => {
			openCommandPalette("bucket:logs");
			setCommandPaletteQuery("manifest");
		});

		expect(palette.current).toEqual({ open: true, query: "manifest", querySeeded: false });
	});

	it("closes without clearing the query, and clears it once a command completes", () => {
		const palette = renderPalette();

		act(() => {
			openCommandPalette("bucket:logs");
			closeCommandPalette();
		});

		expect(palette.current).toEqual({ open: false, query: "bucket:logs", querySeeded: false });

		act(() => {
			openCommandPalette("bucket:logs");
			completeCommandPaletteAction();
		});

		expect(palette.current).toEqual({ open: false, query: "", querySeeded: false });
	});
});
