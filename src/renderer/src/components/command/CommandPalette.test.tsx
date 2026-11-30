/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setOpeningBucket } from "../../state/appUiStore.js";
import { setBuckets } from "../../state/bucketListStore.js";
import { openCommandPalette } from "../../state/commandPaletteStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { CommandPalette } from "./CommandPalette.js";

describe("CommandPalette", () => {
	it("lists commands for the snapshot, bucket list and pending bucket in the stores", () => {
		setRendererSnapshot(makeSnapshot(makeState({}, { diagnosticsOpen: true })));
		setBuckets([{ name: "example-backups", status: "verified", manuallyPinned: false }]);
		setOpeningBucket({ bucket: "example-backups", connectionId, tabId });
		openCommandPalette();

		render(<CommandPalette />);

		expect(screen.getByRole("option", { name: "Close Diagnostics" })).toBeInTheDocument();
		expect(screen.queryByRole("option", { name: "Open Diagnostics" })).not.toBeInTheDocument();
		expect(screen.getByRole("option", { name: "Import Connections" })).toBeInTheDocument();
		const bucket = screen.getByRole("option", { name: "Open Bucket: example-backups" });
		expect(bucket).toHaveAttribute("aria-current", "true");
		expect(bucket).toHaveAttribute("aria-busy", "true");
	});

	it.each([
		["before the renderer snapshot is ready", (): void => openCommandPalette()],
		["while the palette is closed", (): void => setRendererSnapshot(makeSnapshot(makeState()))],
	])("renders nothing %s", (_label, seedStores) => {
		seedStores();

		const { container } = render(<CommandPalette />);

		expect(container).toBeEmptyDOMElement();
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});
});
