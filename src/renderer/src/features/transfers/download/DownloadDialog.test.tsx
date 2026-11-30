/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { OperationReport } from "../../../../../shared/types.js";
import type { DownloadDialogState } from "../../../state/dialogState.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { makeOperationReport } from "../../../test/appTestFixtures.js";
import { activeDialogSource, renderDialog } from "../../dialogs/dialogTestHarness.js";

describe("DownloadDialog", () => {
	it("wires destination, option, and submit controls to the download dialog and its actions", async () => {
		const user = userEvent.setup();
		const api = renderDialog(downloadDialog());

		const destination = screen.getByLabelText("Download destination");
		const conflictPolicy = screen.getByLabelText("If a file already exists");
		const keepBucketPath = screen.getByRole("checkbox", {
			name: "Keep the full path from the bucket root",
		});
		const rememberDefault = screen.getByRole("checkbox", {
			name: "Remember as default download directory",
		});
		const alwaysAsk = screen.getByRole("checkbox", { name: "Always ask before downloads" });
		const startDownload = screen.getByRole("button", { name: "Start download" });

		expect(destination).toHaveAttribute("id", "download-destination");
		expect(destination).toHaveAccessibleDescription("Saves as /tmp/downloads/app.log");
		expect(conflictPolicy).toBeInstanceOf(HTMLSelectElement);
		expect(conflictPolicy).toHaveAttribute("id", "download-conflict-policy");
		expect(keepBucketPath).toHaveAttribute("aria-checked", "false");
		expect(keepBucketPath).toHaveAccessibleDescription("Recreates logs/ inside the destination.");
		expect(rememberDefault).toHaveAttribute("data-slot", "checkbox");
		expect(rememberDefault).toHaveAttribute("aria-checked", "false");
		expect(document.querySelector("input#remember-default-download-directory")).toHaveAttribute(
			"name",
			"rememberDefault",
		);
		expect(document.querySelector("input#always-ask-download-destination")).toHaveAttribute("name", "alwaysAsk");
		expect(alwaysAsk.closest('[data-slot="field"]')).toHaveAttribute("data-orientation", "horizontal");
		expect(startDownload).toHaveClass("bg-primary");
		expect(screen.getByText("Always ask before downloads", { selector: "label" })).toHaveAttribute(
			"for",
			"always-ask-download-destination",
		);

		fireEvent.change(destination, {
			target: { value: "/tmp/one-off" },
		});
		await user.click(keepBucketPath);
		await user.selectOptions(conflictPolicy, "overwrite");
		await user.click(rememberDefault);
		await user.click(alwaysAsk);

		expect(getDialogState()).toEqual(
			downloadDialog({
				alwaysAsk: true,
				conflictPolicy: "overwrite",
				destination: "/tmp/one-off",
				pathLayout: "bucket",
				rememberDefault: true,
			}),
		);

		const form = destination.closest("form");
		await user.click(screen.getByRole("button", { name: "Browse" }));
		await waitFor(() => expect(form).toHaveAttribute("aria-busy", "false"));
		expect(api.chooseDirectory).toHaveBeenCalledTimes(1);
		expect(getDialogState()).toMatchObject({ destination: "/tmp/bucky-downloads", destinationKind: "directory" });

		await user.click(screen.getByRole("button", { name: "Save as file" }));
		await waitFor(() => expect(form).toHaveAttribute("aria-busy", "false"));
		expect(api.chooseSavePath).toHaveBeenCalledTimes(1);
		expect(getDialogState()).toMatchObject({
			destination: "/tmp/bucky-downloads/custom-manifest.json",
			destinationKind: "file",
		});

		await user.click(screen.getByLabelText("Start download"));
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
		expect(api.startDownload).toHaveBeenCalledTimes(1);
	});

	it("reflects a bucket layout as a checked path option", () => {
		renderDialog(downloadDialog({ pathLayout: "bucket" }));

		expect(screen.getByRole("checkbox", { name: "Keep the full path from the bucket root" })).toHaveAttribute(
			"aria-checked",
			"true",
		);
		expect(screen.getByLabelText("Download destination")).toHaveAccessibleDescription(
			"Saves as /tmp/downloads/logs/app.log",
		);
	});

	it("hides exact-file, path layout, and remember-default controls when the selection has none", () => {
		renderDialog(
			downloadDialog({ destination: "", destinationKind: "file", keys: ["logs/app.log", "logs/other.log"] }),
		);

		expect(screen.queryByRole("button", { name: "Save as file" })).not.toBeInTheDocument();
		expect(screen.queryByRole("checkbox", { name: "Keep the full path from the bucket root" })).not.toBeInTheDocument();
		expect(screen.queryByRole("checkbox", { name: "Remember as default download directory" })).not.toBeInTheDocument();
		expect(screen.getByLabelText("Download destination")).not.toHaveAttribute("aria-describedby");
		expect(screen.getByRole("checkbox", { name: "Always ask before downloads" })).toBeInTheDocument();
	});

	it("freezes the complete visible request while configured submission is pending", async () => {
		const submission = Promise.withResolvers<OperationReport>();
		renderDialog(downloadDialog({ destination: "/tmp/captured-downloads", rememberDefault: true }), {
			startDownload: vi.fn<BuckyApi["startDownload"]>(() => submission.promise),
		});

		fireEvent.click(screen.getByLabelText("Start download"));
		const destination = screen.getByLabelText("Download destination");
		await waitFor(() => expect(screen.getByRole("button", { name: "Starting download." })).toBeDisabled());

		expect(destination.closest("form")).toHaveAttribute("aria-busy", "true");
		expect(destination).toBeDisabled();
		expect(destination).toHaveValue("/tmp/captured-downloads");
		expect(destination.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");
		expect(screen.getByRole("button", { name: "Browse" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Save as file" })).toBeDisabled();
		expect(screen.getByLabelText("If a file already exists")).toBeDisabled();
		expect(screen.getByRole("checkbox", { name: "Keep the full path from the bucket root" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(screen.getByRole("checkbox", { name: "Always ask before downloads" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(screen.getByRole("checkbox", { name: "Remember as default download directory" })).toHaveAttribute(
			"aria-disabled",
			"true",
		);
		expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();

		await act(async () => submission.resolve(makeOperationReport("op_download", "download")));
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
	});
});

function downloadDialog(patch: Partial<DownloadDialogState> = {}): DownloadDialogState {
	return {
		kind: "download",
		keys: ["logs/app.log"],
		prefixes: [],
		source: activeDialogSource,
		destination: "/tmp/downloads",
		destinationKind: "directory",
		pathLayout: "selection",
		conflictPolicy: "rename",
		rememberDefault: false,
		alwaysAsk: false,
		...patch,
	};
}
