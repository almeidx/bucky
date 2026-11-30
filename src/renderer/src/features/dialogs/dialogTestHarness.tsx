import { render } from "@testing-library/react";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ConnectionDialogSource, DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { DialogRenderer } from "../workspace/DialogRenderer.js";

// Dialog actions close a dialog whose source is no longer the active tab, so
// dialogs under test are opened from the tab `makeState()` makes active.
export const activeDialogSource: DialogSource = { tabId, connectionId, bucket: "example-backups", prefix: "" };
export const activeConnectionDialogSource: ConnectionDialogSource = { tabId, connectionId };

/** Opens `dialog` over the default snapshot and a mock api, rendered the way the app renders it. */
export function renderDialog(
	dialog: DialogState,
	apiOverrides: Partial<BuckyApi> = {},
	snapshot = makeSnapshot(makeState()),
): BuckyApi {
	const api = installMockApi(snapshot, apiOverrides);
	setRendererSnapshot(snapshot);
	setDialog(dialog);
	render(<DialogRenderer />);
	return api;
}
