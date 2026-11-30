/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { ObjectRow } from "../../../../../shared/types.js";
import type { CreateObjectDialogState } from "../../../state/dialogState.js";
import { connectionId } from "../../../test/appTestFixtures.js";
import { activeDialogSource, renderDialog } from "../../dialogs/dialogTestHarness.js";

describe("CreateObjectDialog", () => {
	it("focuses and describes the name field, then exposes clear validation", async () => {
		const user = userEvent.setup();
		const api = renderDialog(createObjectDialog());

		const dialog = screen.getByRole("dialog", { name: "New Folder" });
		expect(dialog).toHaveAccessibleDescription("Creates an S3 folder marker without overwriting an existing object.");
		const input = screen.getByLabelText("Folder name");
		expect(input).toHaveAccessibleDescription("Stored with a trailing slash and shown as a folder.");
		await waitFor(() => expect(input).toHaveFocus());

		const form = input.closest("form");
		expect(form).toBeInstanceOf(HTMLFormElement);
		fireEvent.submit(form as HTMLFormElement);
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(screen.getByRole("alert")).toHaveTextContent("Enter a folder name.");
		expect(api.createObject).not.toHaveBeenCalled();

		await user.type(input, "nested/name");
		expect(screen.getByRole("alert")).toHaveTextContent("Names cannot contain a slash.");
		expect(screen.getByRole("button", { name: "New Folder" })).toBeDisabled();

		await user.clear(input);
		await user.type(input, "notes");
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "New Folder" }));
		expect(api.createObject).toHaveBeenCalledExactlyOnceWith({
			connectionId,
			bucket: "example-backups",
			prefix: "",
			name: "notes",
			kind: "folder",
			conflictPolicy: "cancel",
		});
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
	});

	it("disables dismissal and duplicate submits while creation is pending", async () => {
		const pending = Promise.withResolvers<ObjectRow>();
		const user = userEvent.setup();
		const api = renderDialog(createObjectDialog({ name: "notes.txt", objectKind: "text-file" }), {
			createObject: vi.fn<BuckyApi["createObject"]>(() => pending.promise),
		});

		await user.click(screen.getByRole("button", { name: "New Text File" }));

		expect(screen.getByLabelText("File name").closest("form")).toHaveAttribute("aria-busy", "true");
		expect(screen.getByRole("button", { name: "Creating text file" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
		expect(api.createObject).toHaveBeenCalledOnce();

		await act(async () => pending.reject(new Error("Access denied")));
		await waitFor(() => expect(screen.getByRole("button", { name: "New Text File" })).toBeEnabled());
	});
});

function createObjectDialog(patch: Partial<CreateObjectDialogState> = {}): CreateObjectDialogState {
	return {
		kind: "create-object",
		objectKind: "folder",
		name: "",
		source: activeDialogSource,
		...patch,
	};
}
