/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
	chooseInspectorAction,
	connectionId,
	installAppTestHooks,
	nextTick,
	renderWithMockApi,
	selectManifest,
} from "../../../test/appTestHarness.js";

describe("object operation dialog failure flow", () => {
	installAppTestHooks();

	it("surfaces rename start failures without closing the dialog", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const { api } = await renderWithMockApi({
			api: {
				startRename: vi.fn(async () => {
					throw new Error("Rename queue unavailable.");
				}),
			},
		});
		const user = userEvent.setup();
		process.on("unhandledRejection", onUnhandled);
		try {
			await selectManifest(user);

			await chooseInspectorAction(user, "Move selection");
			await user.clear(screen.getByLabelText("Destination prefix"));
			await user.type(screen.getByLabelText("Destination prefix"), "archive/");
			await user.click(screen.getByLabelText("Move"));

			await waitFor(() =>
				expect(api.startRename).toHaveBeenCalledWith(
					connectionId,
					expect.objectContaining({
						destinationBucket: "example-backups",
						destinationPrefix: "archive/",
						items: [
							expect.objectContaining({
								sourceKey: "manifest.json",
								destinationKey: "archive/manifest.json",
							}),
						],
					}),
				),
			);
			const dialog = screen.getByRole("dialog", { name: "Move objects" });
			expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
				"Move could not be queued: Rename queue unavailable.",
			);
			expect(within(dialog).getByLabelText("Move")).toBeEnabled();
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});
});
