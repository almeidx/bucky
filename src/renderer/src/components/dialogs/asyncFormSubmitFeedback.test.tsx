/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { OperationReport, RendererSnapshot } from "../../../../shared/types.js";
import type { UploadDialogState } from "../../state/dialogState.js";
import { getDialogState } from "../../state/dialogStore.js";
import { getObjectPage } from "../../state/objectPageStore.js";
import { connectionId } from "../../test/appTestFixtures.js";
import { activeConnectionDialogSource, activeDialogSource, renderDialog } from "./dialogTestHarness.js";

describe("async form submit feedback", () => {
	it("shows upload progress and prevents duplicate form submission", async () => {
		const pending = Promise.withResolvers<OperationReport>();
		const uploadDialog: UploadDialogState = {
			kind: "upload",
			entries: [{ path: "/tmp/manifest.json", kind: "file" }],
			source: activeDialogSource,
			prefix: "",
			conflictPolicy: "overwrite",
		};
		const user = userEvent.setup();
		const api = renderDialog(uploadDialog, { startUpload: vi.fn<BuckyApi["startUpload"]>(() => pending.promise) });

		expect(screen.queryByRole("button", { name: "Close dialog" })).not.toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Start upload" }));

		const pendingButton = screen.getByRole("button", { name: "Starting upload" });
		const dialog = screen.getByRole("dialog", { name: "Upload" });
		expect(pendingButton).toBeDisabled();
		expect(pendingButton).toHaveTextContent("Starting");
		await waitFor(() => expect(dialog).toHaveFocus());
		expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
		expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
		const conflictPolicy = screen.getByLabelText("Remote conflict policy");
		expect(conflictPolicy).toBeDisabled();
		expect(conflictPolicy.closest("[data-slot='field']")).toHaveAttribute("data-disabled", "true");
		await user.selectOptions(conflictPolicy, "skip");
		expect(conflictPolicy).toHaveValue("overwrite");

		const form = pendingButton.closest("form");
		expect(form).toBeInstanceOf(HTMLFormElement);
		expect(form).toHaveAttribute("aria-busy", "true");
		fireEvent.submit(form as HTMLFormElement);
		expect(api.startUpload).toHaveBeenCalledOnce();

		await user.keyboard("{Escape}");
		expect(getDialogState()).toEqual(uploadDialog);

		const overlay = document.querySelector("[data-slot='dialog-overlay']");
		expect(overlay).toBeInstanceOf(HTMLElement);
		await user.click(overlay as HTMLElement);
		expect(getDialogState()).toEqual(uploadDialog);

		await act(async () => pending.reject(new Error("Queue unavailable")));
		await waitFor(() => expect(form).toHaveAttribute("aria-busy", "false"));
		expect(conflictPolicy).toBeEnabled();
		expect(screen.getByRole("button", { name: "Start upload" })).toHaveFocus();

		await user.keyboard("{Escape}");
		expect(getDialogState()).toEqual({ kind: "none" });
	});

	it("disables both manual-bucket submit choices while the selected action is pending", async () => {
		const pending = Promise.withResolvers<RendererSnapshot>();
		const user = userEvent.setup();
		const api = renderDialog({
			kind: "manual-bucket",
			bucket: "logs",
			origin: "sidebar",
			source: activeConnectionDialogSource,
		});
		vi.mocked(api.updateConnection).mockImplementationOnce(() => pending.promise);

		await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

		const pendingButton = screen.getByRole("button", { name: "Saving manual bucket" });
		const bucketInput = screen.getByLabelText("Bucket name");
		expect(pendingButton).toBeDisabled();
		expect(pendingButton).toHaveTextContent("Saving");
		expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Save and open manual bucket" })).toBeDisabled();
		expect(bucketInput).toBeDisabled();
		expect(bucketInput.closest("[data-slot='field']")).toHaveAttribute("data-disabled", "true");
		await user.type(bucketInput, "-changed");
		expect(bucketInput).toHaveValue("logs");
		expect(api.updateConnection).toHaveBeenCalledExactlyOnceWith({
			id: connectionId,
			pinnedBuckets: ["example-backups", "logs"],
		});

		const form = pendingButton.closest("form");
		expect(form).toBeInstanceOf(HTMLFormElement);
		expect(form).toHaveAttribute("aria-busy", "true");
		fireEvent.submit(form as HTMLFormElement);
		expect(api.updateConnection).toHaveBeenCalledOnce();

		await act(async () => pending.reject(new Error("Config locked")));
		await waitFor(() => expect(form).toHaveAttribute("aria-busy", "false"));
		expect(bucketInput).toBeEnabled();

		await user.click(screen.getByRole("button", { name: "Save manual bucket" }));
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
		expect(getObjectPage().status).toBe("Pinned bucket logs for this connection.");
		expect(api.updateTab).not.toHaveBeenCalled();
	});
});
