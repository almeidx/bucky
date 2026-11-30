import { describe, expect, it } from "vitest";
import { makeConnection, makeConnectionSnapshot, makeTab } from "../test/connectionSnapshotTestFixtures.js";
import { closeDialogIfSourceInactive, closeStaleDialog, getDialogState, setDialog } from "./dialogStore.js";
import { getObjectPage, setObjectPage } from "./objectPageStore.js";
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
	it("closes a stale dialog only when it is still the submitted one, and reports why either way", () => {
		seedDialog();

		closeStaleDialog((current) => current.kind === "download", "Selection changed.");

		expect(getDialogState().kind).toBe("row-ceiling");
		expect(getObjectPage().status).toBe("Selection changed.");

		closeStaleDialog((current) => current.kind === "row-ceiling", "Row limit changed.");

		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Row limit changed.");
	});

	it("treats a dialog as stale once the active tab has left its source", () => {
		const connection = makeConnection();
		const tab = makeTab(connection.id);
		const source = { tabId: tab.id, connectionId: connection.id, bucket: "demo-bucket", prefix: "" };
		setRendererSnapshot(makeConnectionSnapshot(connection, tab));
		setObjectPage((current) => ({ ...current, status: "Ready." }));
		seedDialog();

		expect(closeDialogIfSourceInactive(source, () => true, "Selection changed.")).toBe(false);
		expect(getDialogState().kind).toBe("row-ceiling");
		expect(getObjectPage().status).toBe("Ready.");

		expect(closeDialogIfSourceInactive({ ...source, prefix: "logs/" }, () => true, "Selection changed.")).toBe(true);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage().status).toBe("Selection changed.");
	});
});
