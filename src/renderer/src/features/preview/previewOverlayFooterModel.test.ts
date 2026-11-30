import { describe, expect, it } from "vitest";
import { buildPreviewOverlayFooterModel } from "./previewOverlayModel.js";

describe("previewOverlayFooterModel", () => {
	it("builds footer cancel and close button state", () => {
		expect(buildPreviewOverlayFooterModel(undefined)).toEqual({
			cancelButton: undefined,
		});
		expect(buildPreviewOverlayFooterModel({ canceling: true, key: "manifest.json" })).toEqual({
			cancelButton: {
				ariaLabel: "Cancel preview",
				disabled: true,
				label: "Canceling",
			},
		});
	});
});
