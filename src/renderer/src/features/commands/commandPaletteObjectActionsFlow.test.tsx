/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi, selectManifest } from "../../test/appTestHarness.js";

describe("command palette object actions flow", () => {
	installAppTestHooks();

	it("invokes selection actions from the command palette", async () => {
		await renderWithMockApi();
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText");

		await openCommandPaletteForSelectedManifest(user);

		expect(await screen.findByText("Selection")).toBeInTheDocument();
		expect(screen.getByRole("option", { name: "Download Selection" })).toHaveAccessibleDescription(
			"Uses your saved download destination when available.",
		);
		expect(screen.getByText("Download Options")).toBeInTheDocument();
		expect(screen.getByText("Copy Keys")).toBeInTheDocument();
		expect(screen.getByText("Copy S3 URIs")).toBeInTheDocument();
		expect(screen.getByText("Copy selection")).toBeInTheDocument();
		expect(await screen.findByText("Delete Selection")).toBeInTheDocument();
		expect(screen.getByText("Move selection")).toBeInTheDocument();
		expect(screen.getByText("Preview Object")).toBeInTheDocument();
		expect(screen.getByText("Edit Tags")).toBeInTheDocument();
		expect(screen.getByText("Rewrite metadata")).toBeInTheDocument();
		expect(screen.getByText("Create Presigned URL")).toBeInTheDocument();

		await user.click(screen.getByRole("option", { name: "Copy Keys" }));
		expect(writeText).toHaveBeenLastCalledWith("manifest.json");

		await openCommandPalette(user);
		await user.click(screen.getByRole("option", { name: "Copy S3 URIs" }));
		expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

		await openCommandPalette(user);
		await user.click(screen.getByRole("option", { name: "Download Options" }));

		expect(await screen.findByRole("heading", { name: "Download" })).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument());
	});

	it("selects all loaded rows from the command palette", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();

		await openCommandPalette(user);
		await user.click(screen.getByRole("option", { name: "Select All Loaded" }));

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenCalledWith(
				expect.objectContaining({
					selectedKeys: ["configs/", "manifest.json", "README.md"],
					selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
				}),
			),
		);
		expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
	});

	it("opens selection mutation dialogs from the command palette", async () => {
		await renderWithMockApi();
		const user = userEvent.setup();

		await openCommandPaletteForSelectedManifest(user);
		await user.click(screen.getByRole("option", { name: "Move selection" }));

		expect(await screen.findByRole("heading", { name: "Move objects" })).toBeInTheDocument();
		await waitFor(() => expect(screen.getByLabelText("Destination prefix")).toHaveFocus());
		expect(screen.getByLabelText("Destination bucket")).toHaveValue("example-backups");
		expect(screen.getByLabelText("Remote conflict policy")).toHaveValue("cancel");
		expect(screen.getByText(/Move copies each object, then deletes its original/u)).toBeInTheDocument();
		expect(screen.queryByLabelText("Confirmation")).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Cancel" }));
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Move objects" })).not.toBeInTheDocument());
		await waitFor(() => expect(screen.getByRole("grid", { name: "Object list" })).toHaveFocus());

		await openCommandPaletteForSelectedManifest(user);
		await user.click(screen.getByRole("option", { name: "Delete Selection" }));

		const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
		expect(within(deleteDialog).getByText("Review the captured delete request.")).toBeInTheDocument();
		expect(within(deleteDialog).getByText("manifest.json")).toBeInTheDocument();
		expect(within(deleteDialog).getByLabelText("Confirm delete")).toBeEnabled();
		await user.click(within(deleteDialog).getByLabelText("Cancel delete"));
		await waitFor(() => expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument());
	});

	it("keeps delete confirmation focus ahead of palette restoration", async () => {
		const versioning = Promise.withResolvers<string | undefined>();
		await renderWithMockApi({
			api: { bucketVersioning: vi.fn(() => versioning.promise) },
		});
		const user = userEvent.setup();
		await selectManifest(user);
		const objectList = screen.getByLabelText("Object list");
		objectList.focus();

		await openCommandPalette(user);
		await user.click(screen.getByRole("option", { name: "Delete Selection" }));

		const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
		const cancel = within(deleteDialog).getByLabelText("Cancel delete");
		await waitFor(() => expect(cancel).toHaveFocus());

		await user.click(cancel);
		await waitFor(() => expect(objectList).toHaveFocus());
		versioning.resolve(undefined);
		await versioning.promise;
	});
});

async function openCommandPalette(user: UserEvent): Promise<void> {
	await user.keyboard("{Control>}k{/Control}");
}

async function openCommandPaletteForSelectedManifest(user: UserEvent): Promise<void> {
	await selectManifest(user);
	await openCommandPalette(user);
}
