import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../shared/types.js";
import {
	appUiStore,
	setDraggingUpload,
	setOpeningBucket,
	setStartupError,
	setSwitchingConnectionId,
	setTestingConnectionId,
} from "./appUiStore.js";

const connectionId = "connection-1" as ConnectionId;

const tabId = "tab-1" as TabId;

function seedAppUi(): void {
	setStartupError("Snapshot IPC failed.");
	setTestingConnectionId(connectionId);
	setSwitchingConnectionId(connectionId);
	setOpeningBucket({ bucket: "logs", connectionId, tabId });
	setDraggingUpload(true);
}

describe("appUiStore", () => {
	it("preserves the current state object for no-op functional updates", () => {
		seedAppUi();
		const previous = appUiStore.state;

		setStartupError((current) => current);
		setTestingConnectionId((current) => current);
		setSwitchingConnectionId((current) => current);
		setOpeningBucket((current) => current);
		setDraggingUpload((current) => current);

		expect(appUiStore.state).toBe(previous);
	});

	it("updates and resets app UI state", () => {
		seedAppUi();

		expect(appUiStore.state).toEqual({
			draggingUpload: true,
			openingBucket: { bucket: "logs", connectionId, tabId },
			startupError: "Snapshot IPC failed.",
			switchingConnectionId: connectionId,
			testingConnectionId: connectionId,
		});

		setStartupError(undefined);
		setTestingConnectionId(undefined);
		setSwitchingConnectionId(undefined);
		setOpeningBucket(undefined);
		setDraggingUpload(false);

		expect(appUiStore.state).toEqual({ draggingUpload: false });
	});
});
