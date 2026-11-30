/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import { installAppTestHooks, makeActiveTabSwitchSnapshot, makeState } from "../../../test/appTestHarness.js";
import {
	openUploadDialog,
	renderUploadReady,
	startUploadFromDialog,
	uploadDialogName,
} from "./uploadFlowTestHelpers.js";

describe("upload stale guard flow", () => {
	installAppTestHooks();

	it("does not start uploads from stale dialogs after active tab changes", async () => {
		let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
		const initialState = makeState();
		const { api, user } = await renderUploadReady({
			appState: initialState,
			api: {
				chooseUploadPaths: vi.fn<BuckyApi["chooseUploadPaths"]>(async () => [{ path: "/tmp/site", kind: "directory" }]),
				onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
					pushSnapshot = callback;
					return () => undefined;
				}),
			},
		});

		const dialog = await openUploadDialog(user);
		await waitFor(() => expect(pushSnapshot).toBeDefined());
		act(() => {
			pushSnapshot?.(makeActiveTabSwitchSnapshot(initialState));
		});
		await startUploadFromDialog(user, dialog);

		expect(api.startUpload).not.toHaveBeenCalled();
		expect(
			await screen.findByText("Upload target changed. Choose the files or folders again to upload."),
		).toBeInTheDocument();
		expect(screen.queryByRole("dialog", { name: uploadDialogName })).toBeNull();
	});
});
