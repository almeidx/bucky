/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setPreviewRequest } from "../../../state/requestLifecycleStore.js";
import { objectDetails, seedSelection } from "../inspectorTestHelpers.js";
import { InspectorDetailsActions } from "./InspectorDetailsActions.js";

beforeEach(() => {
	vi.spyOn(toast, "success").mockImplementation(() => "toast-id");
	return () => {
		vi.restoreAllMocks();
	};
});

describe("InspectorDetailsActions", () => {
	it("copies the public URL from the inspector button", async () => {
		seedSelection(objectDetails);
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
		render(<InspectorDetailsActions />);

		await user.click(screen.getByRole("button", { name: "Copy public URL" }));

		expect(writeText).toHaveBeenCalledOnce();
		expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^https?:\/\/.*docs\/report\.txt$/u));
	});

	it("disables preview while a preview request is pending", async () => {
		const api = seedSelection(objectDetails);
		setPreviewRequest({ canceling: false, key: objectDetails.key, requestId: "preview-1" });
		const user = userEvent.setup();

		render(<InspectorDetailsActions />);

		expect(screen.getByRole("button", { name: "Preview object" })).toBeDisabled();
		const spinner = screen.getByRole("status", { name: "Loading" });
		expect(spinner).toHaveAttribute("data-icon", "inline-start");
		expect(spinner).toHaveAttribute("data-slot", "spinner");
		expect(screen.getByText("Previewing")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Preview object" }));
		expect(api.preview).not.toHaveBeenCalled();
	});
});
