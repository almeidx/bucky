/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PresignDialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { activeDialogSource, renderDialog } from "../../dialogs/dialogTestHarness.js";
import {
	presignDialogFormValues,
	PresignDialogResult,
	presignExpiryDialogValue,
	presignExpiryFieldValue,
} from "./PresignDialog.js";

describe("PresignDialog", () => {
	it("announces each generated URL without exposing it and copies the latest result", async () => {
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText");
		const dialog: PresignDialogState = {
			kind: "presign",
			source: activeDialogSource,
			key: "reports/manifest.json",
			expires: 120,
			filename: "manifest.json",
		};
		const showResult = (url: string, requestRevision: number): void =>
			act(() => setDialog({ ...dialog, requestRevision, result: { expiresInSeconds: 120, url, warnings: [] } }));
		const api = renderDialog(dialog);

		expect(screen.getByText("Expiration seconds")).toHaveAttribute("for", "presign-expiration-seconds");
		expect(screen.getByText("Download filename")).toHaveAttribute("for", "presign-download-filename");
		expect(screen.getByText("example-backups")).toBeInTheDocument();
		expect(screen.getByText("reports/manifest.json")).toBeInTheDocument();
		let resultStatus = screen.getByRole("status", { name: "Presigned URL status" });
		expect(resultStatus).toBeEmptyDOMElement();

		showResult("https://signed.example.test/first", 1);
		const initialStatus = resultStatus;
		resultStatus = screen.getByRole("status", { name: "Presigned URL status" });
		expect(resultStatus).not.toBe(initialStatus);
		await waitFor(() => expect(resultStatus).toHaveTextContent("Presigned URL generated."));
		expect(resultStatus).not.toHaveTextContent("https://signed.example.test");

		const firstResultStatus = resultStatus;
		showResult("https://signed.example.test/second", 2);
		resultStatus = screen.getByRole("status", { name: "Presigned URL status" });
		expect(resultStatus).not.toBe(firstResultStatus);
		expect(resultStatus).toHaveTextContent("Presigned URL generated.");
		expect(resultStatus).not.toHaveTextContent("https://signed.example.test");

		await user.click(screen.getByLabelText("Copy presigned URL"));

		expect(writeText).toHaveBeenCalledExactlyOnceWith("https://signed.example.test/second");
		expect(api.presign).not.toHaveBeenCalled();
	});

	it("uses the default alert for successful-result expiry and credential caveats", () => {
		const warning = "This connection uses temporary credentials; the URL expires when the session token expires.";

		render(
			<PresignDialogResult
				result={{
					expiresInSeconds: 120,
					url: "https://signed.example.test/result",
					warnings: [warning],
				}}
			/>,
		);

		const alert = screen.getByText(warning).closest('[data-slot="alert"]');
		expect(alert).toHaveClass("text-card-foreground");
		expect(alert).not.toHaveClass("text-destructive");
	});
});

describe("presign dialog form values", () => {
	it("uses blank field state for non-finite stored expiry values", () => {
		expect(presignDialogFormValues({ expires: Number.NaN, filename: "report.json" })).toEqual({
			expires: "",
			filename: "report.json",
		});
	});

	it("coerces expiry field values between input and dialog state", () => {
		expect(presignExpiryFieldValue("")).toBe("");
		expect(presignExpiryDialogValue("")).toBeNaN();
		expect(presignExpiryFieldValue("900")).toBe(900);
		expect(presignExpiryDialogValue(900)).toBe(900);
	});
});
