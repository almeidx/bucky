/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorDetailsFieldList } from "./InspectorDetailsFieldList.js";

afterEach(() => {
	vi.restoreAllMocks();
});

describe("InspectorDetailsFieldList", () => {
	it("copies copyable field values and skips non-copyable prose rows", async () => {
		const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
		const copied = vi.spyOn(toast, "success").mockImplementation(() => "toast-id");
		const { getByRole, queryByRole } = render(
			<InspectorDetailsFieldList
				sections={[
					{
						id: "integrity",
						title: "Integrity",
						fields: [
							{ label: "ETag", value: '"d41d8cd98f00b204e9800998ecf8427e"' },
							{
								copyable: false,
								label: "ETag note",
								value: "Multipart ETag; not a whole-file MD5 checksum.",
							},
						],
					},
				]}
			/>,
		);

		fireEvent.click(getByRole("button", { name: "Integrity" }));
		fireEvent.click(getByRole("button", { name: "Copy ETag" }));

		expect(writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"');
		await vi.waitFor(() => expect(copied).toHaveBeenCalledWith("ETag copied"));
		expect(queryByRole("button", { name: "Copy ETag note" })).not.toBeInTheDocument();
	});
});
