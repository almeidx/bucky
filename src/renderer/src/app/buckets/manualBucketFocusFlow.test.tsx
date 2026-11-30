/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import { setDialog } from "../../state/dialogStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import {
	connectionId,
	installAppTestHooks,
	installMockApi,
	makeSnapshot,
	makeState,
	renderWithMockApi,
	tabId,
} from "../../test/appTestHarness.js";
import { resetRendererStores } from "../../test/rendererStateResets.js";
import { saveManualBucket } from "./manualBucket.js";
import { manualBucketDialog } from "./manualBucketActionRunnerTestFixtures.js";
import { manualBucketHeadingName } from "./manualBucketInputFlowTestHelpers.js";

describe("manual bucket focus restoration", () => {
	installAppTestHooks();

	it.each([false, true])(
		"does not move focus into a replacement workspace after saving (openAfterSave=%s)",
		async (openAfterSave) => {
			// Stands in for the workspace the save hands focus back to. A mounted app
			// would add its own frames to the ones captured below.
			const previousFocusTarget = document.createElement("button");
			if (openAfterSave) {
				previousFocusTarget.setAttribute("aria-label", "Object list");
			} else {
				previousFocusTarget.setAttribute("data-manual-bucket-dialog-opener", "");
			}
			document.body.append(previousFocusTarget);
			setRendererSnapshot(makeSnapshot(makeState()));
			installMockApi();
			setDialog({ ...manualBucketDialog("logs"), source: { tabId, connectionId } });
			const pendingFrames: FrameRequestCallback[] = [];
			const captureFrame = (callback: FrameRequestCallback): number => pendingFrames.push(callback);
			const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation(captureFrame);
			try {
				await saveManualBucket(async () => undefined, openAfterSave);
			} finally {
				requestFrame.mockRestore();
			}
			expect(pendingFrames).toHaveLength(1);

			// Keep the old action's pending frame while replacing the workspace, as
			// happens between tests sharing the renderer module registry.
			previousFocusTarget.remove();
			resetRendererStores();
			await renderWithMockApi();
			await screen.findByText("manifest.json");
			const nextControl = openAfterSave
				? screen.getByRole("button", { name: "Bucket actions" })
				: screen.getByRole("textbox", { name: "Path or S3 URI" });
			nextControl.focus();

			const nextFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation(captureFrame);
			try {
				await act(async () => pendingFrames.shift()?.(0));
				expect(nextControl).toHaveFocus();
				expect(pendingFrames).toHaveLength(0);
			} finally {
				nextFrame.mockRestore();
			}

			await chooseSidebarBucketAction(userEvent.setup(), "Add manual bucket");
			expect(await screen.findByRole("dialog", { name: manualBucketHeadingName })).toBeInTheDocument();
		},
	);
});
