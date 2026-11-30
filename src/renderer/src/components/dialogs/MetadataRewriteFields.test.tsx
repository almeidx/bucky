/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { getDialogState, type MetadataDialogState, setDialog } from "../../state/dialogStore.js";
import { makeMetadataDialog } from "./metadataDialogStateTestFixtures.js";
import { MetadataRewriteFields } from "./MetadataRewriteFields.js";
import { metadataDialogUserMetadataWarnings } from "./metadataRewriteValidationState.js";
import { useMetadataRewriteForm } from "./useMetadataRewriteForm.js";

describe("MetadataRewriteFields", () => {
	afterEach(() => {
		cleanup();
	});

	it("associates every metadata control with its explicit label", () => {
		const dialog = makeMetadataDialog({
			contentType: "application/json",
			userMetadata: "owner=ops",
		});
		const { container } = render(<MetadataRewriteFieldsProbe dialog={dialog} />);

		const expectedControls = [
			{
				id: "metadata-rewrite-content-type",
				label: "Content type",
				value: "application/json",
			},
			{
				id: "metadata-rewrite-content-disposition",
				label: "Content disposition",
				value: "",
			},
			{
				id: "metadata-rewrite-content-encoding",
				label: "Content encoding",
				value: "",
			},
			{
				id: "metadata-rewrite-cache-control",
				label: "Cache control",
				value: "",
			},
			{
				id: "metadata-rewrite-user-metadata",
				label: "User metadata",
				value: "owner=ops",
			},
		] as const;

		for (const { id, label, value } of expectedControls) {
			const control = screen.getByRole("textbox", { name: label });
			const explicitLabel = container.querySelector<HTMLLabelElement>(`label[for="${id}"]`);
			expect(explicitLabel).toHaveTextContent(label);
			expect(control).toHaveAttribute("aria-label", label);
			expect(control).toHaveValue(value);
		}
	});

	it("bridges field edits back into the matching metadata dialog", () => {
		const dialog = makeMetadataDialog();
		setDialog(dialog);
		render(<MetadataRewriteFieldsProbe dialog={dialog} />);

		fireEvent.change(screen.getByLabelText("Content type"), {
			target: { value: "application/problem+json" },
		});
		expect(getDialogState()).toMatchObject({ contentType: "application/problem+json" });

		fireEvent.change(screen.getByLabelText("User metadata"), {
			target: { value: "owner=ops" },
		});
		expect(getDialogState()).toMatchObject({ contentType: "application/problem+json", userMetadata: "owner=ops" });
	});
});

function MetadataRewriteFieldsProbe({ dialog }: { dialog: MetadataDialogState }): ReactElement {
	const form = useMetadataRewriteForm(dialog);
	return (
		<MetadataRewriteFields
			disabled={false}
			dialog={dialog}
			form={form}
			userMetadataWarnings={metadataDialogUserMetadataWarnings(dialog)}
		/>
	);
}
