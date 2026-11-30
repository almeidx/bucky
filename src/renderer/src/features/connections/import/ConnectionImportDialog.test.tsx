/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../../../../shared/types.js";
import type { ConnectionDialogState } from "../../../state/dialogState.js";
import { installAppTestHooks } from "../../../test/appTestHarness.js";
import { renderDialog } from "../../dialogs/dialogTestHarness.js";

describe("ConnectionImportDialog", () => {
	installAppTestHooks();

	it("distinguishes source, provider, selection, and unavailable credentials", async () => {
		const user = userEvent.setup();
		renderImportDialog({
			importCandidates: [
				candidate({ maskedAccessKeyId: "AKIA...VIEW" }),
				candidate({
					id: "rclone:shared",
					source: "rclone",
					provider: "cloudflare-r2",
					maskedAccessKeyId: "R2KE...VIEW",
				}),
				candidate({
					displayName: "Missing credentials",
					hasSecret: false,
					id: "rclone:missing",
					provider: undefined,
					source: "rclone",
				}),
			],
		});

		expect(screen.getByText("AWS CLI available")).toBeInTheDocument();
		expect(screen.getByText("rclone unavailable")).toBeInTheDocument();

		const awsRow = screen.getByRole("button", {
			name: "Select Shared profile from AWS CLI, AWS S3",
		});
		const rcloneRow = screen.getByRole("button", {
			name: "Select Shared profile from rclone, Cloudflare R2",
		});
		const missingRow = screen.getByRole("button", {
			name: "Select Missing credentials from rclone, Custom S3-compatible",
		});

		expect(awsRow).toHaveAttribute("aria-pressed", "true");
		expect(within(awsRow).getByText("Selected")).toBeInTheDocument();
		expect(within(awsRow).getByText("Access key AKIA...VIEW")).toBeInTheDocument();
		expect(within(rcloneRow).getByText("Access key R2KE...VIEW")).toBeInTheDocument();
		expect(missingRow).toBeDisabled();
		expect(within(missingRow).getByText(/Secret credentials were not found/u)).toBeInTheDocument();

		await user.click(rcloneRow);

		expect(rcloneRow).toHaveAttribute("aria-pressed", "true");
		expect(awsRow).toHaveAttribute("aria-pressed", "false");
		expect(
			screen.getByRole("button", {
				name: "Import selected: Shared profile from rclone",
			}),
		).toBeEnabled();
		expect(screen.queryByText(/RAW_SECRET|X-Amz-Signature/u)).not.toBeInTheDocument();
	});

	it("locks every competing action behind one pending import", () => {
		renderImportDialog({
			importCandidates: [candidate()],
			importingCandidateId: "aws:shared",
		});

		expect(document.querySelector("#connection-import-dialog")).toHaveAttribute("aria-busy", "true");
		for (const button of screen.getAllByRole("button")) {
			expect(button).toBeDisabled();
		}
		expect(document.querySelectorAll('[data-slot="spinner"]')).toHaveLength(1);
	});

	it("replaces candidate content with one announced scanning state", () => {
		renderImportDialog({
			importCandidates: undefined,
			importLoading: true,
		});

		expect(screen.getByRole("status")).toHaveTextContent("Scanning readable profile files…");
		expect(screen.getByRole("button", { name: "Scanning profiles" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Import selected" })).toBeDisabled();
		expect(document.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(screen.queryByRole("list", { name: "Detected profiles" })).not.toBeInTheDocument();
		expect(screen.queryByText("No importable profiles found")).not.toBeInTheDocument();
	});
});

// The default snapshot can read AWS CLI profiles and cannot read rclone's.
function renderImportDialog(patch: Partial<ConnectionDialogState> = {}): void {
	renderDialog({
		kind: "connection",
		importCandidates: [],
		importLoading: false,
		importMode: true,
		importReturnToManual: true,
		...patch,
	});
}

function candidate(overrides: Partial<ImportCandidate> = {}): ImportCandidate {
	return {
		displayName: "Shared profile",
		endpoint: "https://s3.amazonaws.com/RAW_SECRET?X-Amz-Signature=RAW_SECRET",
		hasSecret: true,
		id: "aws:shared",
		profileName: "shared",
		provider: "aws-s3",
		source: "aws",
		...overrides,
	};
}
