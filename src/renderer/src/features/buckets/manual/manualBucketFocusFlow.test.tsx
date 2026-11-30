/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { resetAppSession } from "../../../state/appSession.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import { chooseSidebarBucketAction } from "../sidebar/sidebarBucketActionsTestHelpers.js";
import { fillManualBucketName, manualBucketHeadingName } from "./manualBucketInputFlowTestHelpers.js";

describe("manual bucket focus restoration", () => {
	installAppTestHooks();

	it.each([false, true])(
		"does not move focus into a replacement workspace after saving (openAfterSave=%s)",
		async (openAfterSave) => {
			const { api } = await renderWithMockApi();
			await screen.findByText("manifest.json");
			const user = userEvent.setup();
			const dialog = await fillManualBucketName(user, "logs");
			const pendingFrames: FrameRequestCallback[] = [];
			const captureFrame = (callback: FrameRequestCallback): number => pendingFrames.push(callback);
			const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation(captureFrame);
			try {
				await user.click(
					within(dialog).getByRole("button", {
						name: openAfterSave ? "Save and open manual bucket" : "Save manual bucket",
					}),
				);
				await waitFor(() =>
					expect(screen.queryByRole("dialog", { name: manualBucketHeadingName })).not.toBeInTheDocument(),
				);
			} finally {
				requestFrame.mockRestore();
			}
			expect(api.updateConnection).toHaveBeenCalledWith(
				expect.objectContaining({ pinnedBuckets: ["example-backups", "logs"] }),
			);
			// The save's focus restoration is among them; the closing dialog may add frames of its own.
			expect(pendingFrames.length).toBeGreaterThan(0);

			// Keep the old action's pending frames while replacing the app, as happens
			// between tests sharing the renderer module registry.
			cleanup();
			resetAppSession();
			await renderWithMockApi();
			await screen.findByText("manifest.json");
			const nextControl = openAfterSave
				? screen.getByRole("button", { name: "Bucket actions" })
				: screen.getByRole("textbox", { name: "Path or S3 URI" });
			nextControl.focus();

			const nextFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation(captureFrame);
			try {
				await act(async () => {
					for (const frame of pendingFrames.splice(0)) {
						frame(0);
					}
				});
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
