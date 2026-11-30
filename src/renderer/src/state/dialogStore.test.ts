import { describe, expect, it } from "vitest";
import { makeConnection, makeConnectionSnapshot, makeTab } from "../test/connectionSnapshotTestFixtures.js";
import { closeDialogIfSourceInactive, closeStaleDialog, dialogStore, resetDialog, setDialog } from "./dialogStore.js";
import { objectPageStore, setObjectPage } from "./objectPageStore.js";
import { setRendererSnapshot } from "./rendererSnapshotStore.js";

function seedDialog(): void {
	setDialog({
		ceiling: 1_000,
		kind: "row-ceiling",
		loadedCount: 1_000,
		nextCeiling: 2_000,
	});
}

describe("dialogStore", () => {
	it("preserves the current state object for no-op functional updates", () => {
		seedDialog();
		const previous = dialogStore.state;

		setDialog((current) => current);

		expect(dialogStore.state).toBe(previous);
	});

	it("updates and resets dialog state", () => {
		seedDialog();

		expect(dialogStore.state).toEqual({
			ceiling: 1_000,
			kind: "row-ceiling",
			loadedCount: 1_000,
			nextCeiling: 2_000,
		});

		setDialog((current) => (current.kind === "row-ceiling" ? { ...current, nextCeiling: 3_000 } : current));

		expect(dialogStore.state).toMatchObject({
			kind: "row-ceiling",
			nextCeiling: 3_000,
		});

		resetDialog();

		expect(dialogStore.state).toEqual({ kind: "none" });
	});

	it("closes a stale dialog only when it is still the submitted one, and reports why either way", () => {
		seedDialog();

		closeStaleDialog((current) => current.kind === "download", "Selection changed.");

		expect(dialogStore.state.kind).toBe("row-ceiling");
		expect(objectPageStore.state.status).toBe("Selection changed.");

		closeStaleDialog((current) => current.kind === "row-ceiling", "Row limit changed.");

		expect(dialogStore.state).toEqual({ kind: "none" });
		expect(objectPageStore.state.status).toBe("Row limit changed.");
	});

	it("treats a dialog as stale once the active tab has left its source", () => {
		const connection = makeConnection();
		const tab = makeTab(connection.id);
		const source = { tabId: tab.id, connectionId: connection.id, bucket: "demo-bucket", prefix: "" };
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage((current) => ({ ...current, status: "Ready." }));
		seedDialog();

		expect(closeDialogIfSourceInactive(source, () => true, "Selection changed.")).toBe(false);
		expect(dialogStore.state.kind).toBe("row-ceiling");
		expect(objectPageStore.state.status).toBe("Ready.");

		expect(closeDialogIfSourceInactive({ ...source, prefix: "logs/" }, () => true, "Selection changed.")).toBe(true);
		expect(dialogStore.state).toEqual({ kind: "none" });
		expect(objectPageStore.state.status).toBe("Selection changed.");
	});
});
