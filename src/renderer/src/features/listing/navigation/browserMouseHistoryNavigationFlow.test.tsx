/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

function mouseHistoryListPrefix() {
	return vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
		bucket: request.bucket,
		prefix: request.prefix,
		rows:
			request.prefix === ""
				? [
						{
							id: "prefix:configs/",
							type: "prefix" as const,
							key: "configs/",
							displayName: "configs",
						},
					]
				: [
						{
							id: `object:${request.prefix}item.json`,
							type: "object" as const,
							key: `${request.prefix}item.json`,
							displayName: "item.json",
							size: 128,
						},
					],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	}));
}

async function renderAtConfigsPrefix() {
	const listPrefix = mouseHistoryListPrefix();
	const { api } = await renderWithMockApi({ api: { listPrefix } });
	const user = userEvent.setup();

	await screen.findByText("configs");
	await user.dblClick(screen.getByText("configs"));
	await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })));
	await waitFor(() =>
		expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "configs/", loaded: true })),
	);

	return { api, listPrefix };
}

function fireHistoryMouseButton(button: 3 | 4): void {
	fireEvent.mouseDown(window, { button });
	fireEvent.mouseUp(window, { button });
}

describe("browser mouse history navigation flow", () => {
	installAppTestHooks();

	it("tracks prefix history from mouse back and forward buttons", async () => {
		const { api, listPrefix } = await renderAtConfigsPrefix();

		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		fireHistoryMouseButton(3);

		await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "",
					historyBack: [],
					historyForward: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "configs/",
						}),
					],
				}),
			),
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
		expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByLabelText("Forward")).toBeEnabled();

		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		fireHistoryMouseButton(4);

		await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "configs/",
					historyBack: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "",
						}),
					],
					historyForward: [],
				}),
			),
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
		expect(screen.getByLabelText("Back")).toBeEnabled();
		expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");
	});
});
