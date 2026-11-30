/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { getDialogState } from "../../state/dialogStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../test/appTestFixtures.js";
import { renderDialog } from "../dialogs/dialogTestHarness.js";

describe("DialogRenderer", () => {
	it("renders connection edits in a plain dialog that removes the active tab's connection", async () => {
		const connection = makeSnapshot(makeState()).config.connections[0]!;

		renderDialog({ kind: "connection", connection });

		expect(screen.getByRole("dialog")).toBeInTheDocument();
		expect(screen.queryByRole("alertdialog")).toBeNull();

		await userEvent.setup().click(screen.getByRole("button", { name: "Remove connection" }));

		expect(getDialogState()).toEqual({
			kind: "confirm-remove-connection",
			connection,
			source: {
				tabId,
				connectionId,
				bucket: "example-backups",
				prefix: "",
			},
		});
	});

	it("routes destructive confirmations through the alert dialog frame", () => {
		const connection = makeSnapshot(makeState()).config.connections[0]!;

		renderDialog({ connection, kind: "confirm-remove-connection" });

		expect(screen.getByRole("alertdialog", { name: "Remove Connection" })).toBeInTheDocument();
		expect(screen.queryByRole("dialog")).toBeNull();
	});
});
