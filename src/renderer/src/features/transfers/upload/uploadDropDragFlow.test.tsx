/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("upload drop drag flow", () => {
	installAppTestHooks();

	it("clears upload drag feedback when files leave the drop target", async () => {
		const droppedFilePaths = vi.fn(async (files: File[]) =>
			files.map((file) => ({ path: file.name, kind: "file" as const })),
		);
		await renderWithMockApi({
			api: {
				droppedFilePaths,
			},
		});
		const objectList = await screen.findByRole("grid", { name: "Object list" });
		const file = new File(["content"], "leaving.txt");
		const dataTransfer = {
			dropEffect: "none",
			files: [file],
			types: ["Files"],
		};

		fireEvent.dragOver(objectList, { dataTransfer });

		expect(dataTransfer.dropEffect).toBe("copy");
		expect(screen.getByText("Drop files or folders to upload")).toBeInTheDocument();

		fireEvent.dragLeave(objectList, { dataTransfer, relatedTarget: null });

		await waitFor(() => expect(screen.queryByText("Drop files or folders to upload")).not.toBeInTheDocument());
		expect(droppedFilePaths).not.toHaveBeenCalled();
	});
});
