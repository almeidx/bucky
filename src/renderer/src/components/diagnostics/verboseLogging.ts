import { buckyApi } from "../../app/buckyApi.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { applyVerboseLoggingSnapshot } from "../../state/rendererSnapshotStore.js";

let pending = false;

onAppSessionReset(() => {
	pending = false;
});

/**
 * Saves the verbose-logging setting; a change made while another is being
 * saved is ignored. Resolves to the failure message when saving failed.
 */
export async function setVerboseLogging(enabled: boolean): Promise<string | undefined> {
	if (pending) {
		return undefined;
	}
	pending = true;
	try {
		applyVerboseLoggingSnapshot(await buckyApi().setVerboseLogging(enabled));
		return undefined;
	} catch (error) {
		return `Verbose logging update failed: ${userActionErrorMessage(error)}`;
	} finally {
		pending = false;
	}
}
