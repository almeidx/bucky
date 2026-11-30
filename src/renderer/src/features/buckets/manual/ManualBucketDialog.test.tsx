/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ManualBucketDialogState } from "../../../state/dialogState.js";
import { activeConnectionDialogSource, renderDialog } from "../../dialogs/dialogTestHarness.js";

describe("ManualBucketDialog", () => {
	it("labels the bucket field and exposes its touched validation state", async () => {
		const user = userEvent.setup();

		renderDialog(manualBucketDialog(""));

		const input = screen.getByLabelText("Bucket name");

		expect(screen.getByText("Bucket name")).toHaveAttribute("for", "manual-bucket-name");
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).toHaveAccessibleDescription("Enter a bucket name or s3://bucket/path; only the bucket is pinned.");

		await user.click(input);
		await user.tab();

		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAttribute("aria-describedby", "manual-bucket-name-description manual-bucket-name-error");
		expect(screen.getByRole("alert")).toHaveTextContent("Enter a bucket name or an s3:// URI.");

		await user.type(input, "logs");

		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).toHaveAttribute("aria-describedby", "manual-bucket-name-description");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Save manual bucket" })).toHaveClass("bg-secondary");
		const saveAndOpen = screen.getByRole("button", { name: "Save and open manual bucket" });
		expect(saveAndOpen).toBeEnabled();
		expect(saveAndOpen).toHaveClass("bg-primary");
	});

	it("describes blocked submission and returns focus to the invalid bucket field", () => {
		const api = renderDialog(manualBucketDialog(""));

		const input = screen.getByLabelText("Bucket name");
		const form = input.closest("form");
		expect(form).toBeInstanceOf(HTMLFormElement);

		fireEvent.submit(form as HTMLFormElement);

		expect(input).toHaveFocus();
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAttribute("aria-describedby", "manual-bucket-name-description manual-bucket-name-error");
		expect(screen.getByRole("alert")).toHaveTextContent("Enter a bucket name or an s3:// URI.");
		expect(api.updateConnection).not.toHaveBeenCalled();
		expect(api.listBuckets).not.toHaveBeenCalled();
	});

	it("rejects unsupported URI schemes with a specific associated error", async () => {
		const user = userEvent.setup();

		renderDialog(manualBucketDialog(""));

		const input = screen.getByLabelText("Bucket name");
		await user.type(input, "https://reports/archive");
		await user.tab();

		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(screen.getByRole("alert")).toHaveTextContent("Use a bucket name or an s3:// URI.");
		expect(screen.getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Save and open manual bucket" })).toBeDisabled();
	});

	it("allows long backend failures to wrap inside the compact dialog", () => {
		renderDialog({
			...manualBucketDialog("logs"),
			error: `Manual bucket save failed: ${"endpoint".repeat(40)}`,
		});

		const alert = screen.getByRole("alert", { name: "Action failed" });
		expect(alert).toHaveClass("min-w-0");
		expect(alert.querySelector("[data-slot='alert-description']")).toHaveClass("min-w-0", "break-words");
	});
});

function manualBucketDialog(bucket: string): ManualBucketDialogState {
	return { kind: "manual-bucket", bucket, origin: "sidebar", source: activeConnectionDialogSource };
}
