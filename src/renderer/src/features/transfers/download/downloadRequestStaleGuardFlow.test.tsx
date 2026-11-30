/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeState,
	renderWithMockApi,
	selectManifest,
} from "../../../test/appTestHarness.js";

describe("download request stale guard flow", () => {
	installAppTestHooks();

	it("does not start downloads from stale dialogs after active tab changes", async () => {
		let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
		const initialState = makeState();
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: {
				onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
					pushSnapshot = callback;
					return () => undefined;
				}),
			},
		});
		const user = userEvent.setup();
		await selectManifest(user);

		await user.click(screen.getByLabelText("Download"));
		await user.click(await screen.findByRole("button", { name: "Browse" }));
		expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");

		await waitFor(() => expect(pushSnapshot).toBeDefined());
		act(() => {
			pushSnapshot?.(makeActiveTabSwitchSnapshot(initialState));
		});
		await user.click(screen.getByLabelText("Start download"));

		await screen.findByText("Download selection changed. Select the items again to start a download.");
		expect(screen.queryByRole("dialog", { name: "Download" })).toBeNull();
		expect(api.startDownload).not.toHaveBeenCalled();
	});
});
