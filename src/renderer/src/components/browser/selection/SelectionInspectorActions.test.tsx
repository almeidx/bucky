/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "#components/ui/tooltip";
import type { ObjectRow } from "../../../../../shared/types.js";
import { dialogSourceFromTab } from "../../../state/dialogSources.js";
import { getDialogState, resetDialog } from "../../../state/dialogStore.js";
import { getRendererActiveTab, setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { setFolderSizePrefixRequests } from "../../../state/requestLifecycleStore.js";
import { seedSelection } from "../details/inspectorTestHelpers.js";
import { SelectionInspectorCopyActions } from "./SelectionInspectorCopyActions.js";
import { SelectionInspectorPrimaryActions } from "./SelectionInspectorPrimaryActions.js";

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

const rows: ObjectRow[] = [
	{ id: "object:one.txt", type: "object", key: "one.txt", displayName: "one.txt" },
	{ id: "object:two.txt", type: "object", key: "two.txt", displayName: "two.txt" },
];

describe("SelectionInspectorActions", () => {
	it("composes icon-only actions with shadcn buttons and tooltips", async () => {
		seedSelection(undefined, ...rows);
		const user = userEvent.setup();

		render(
			<TooltipProvider>
				<SelectionInspectorPrimaryActions />
			</TooltipProvider>,
		);

		const download = screen.getByRole("button", { name: "Download" });
		const rename = screen.getByRole("button", { name: "Move selection" });
		const deleteButton = screen.getByRole("button", { name: "Delete" });
		for (const button of [download, rename, deleteButton]) {
			expect(button).toHaveAttribute("data-slot", "tooltip-trigger");
			expect(button).toHaveAttribute("data-base-ui-tooltip-trigger");
			expect(button).toHaveAttribute("type", "button");
			expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
		}

		for (const [button, label] of [
			[download, "Download"],
			[rename, "Move selection"],
			[deleteButton, "Delete"],
		] as const) {
			await user.hover(button);
			expect(await screen.findByText(label, { selector: '[data-slot="tooltip-content"]' })).toBeVisible();
			await user.unhover(button);
		}
		await user.click(download);
		expect(getDialogState()).toMatchObject({ kind: "download", keys: rows.map((row) => row.key) });
		resetDialog();

		await user.click(rename);
		expect(getDialogState()).toMatchObject({ kind: "rename", rows, operation: "move" });
		resetDialog();

		await user.click(deleteButton);
		await vi.waitFor(() =>
			expect(getDialogState()).toMatchObject({ kind: "confirm-delete", keys: rows.map((row) => row.key) }),
		);
	});

	it("preserves bucket-dependent copy action states and callbacks", async () => {
		seedSelection(undefined, ...rows);
		setActiveTabBucket(undefined);
		const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
		vi.spyOn(toast, "success").mockImplementation(() => "toast-id");
		const user = userEvent.setup();
		const { rerender } = render(<SelectionInspectorCopyActions />);

		const unavailableBucket = screen.getByRole("button", { name: "Copy bucket name" });
		expect(unavailableBucket).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("button", { name: "Copy selected keys" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Copy selected S3 URIs" })).toHaveAttribute("aria-disabled", "true");
		await user.tab();
		expect(unavailableBucket).toHaveFocus();
		expect(await screen.findByText("Bucket required.", { selector: '[data-slot="tooltip-content"]' })).toBeVisible();

		act(() => setActiveTabBucket("example-backups"));
		rerender(<SelectionInspectorCopyActions bucket="example-backups" />);

		for (const button of screen.getAllByRole("button")) {
			expect(button).toHaveAttribute("data-slot", "tooltip-trigger");
			expect(button).toHaveAttribute("type", "button");
			expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
			expect(button).toBeEnabled();
		}
		await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
		await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
		await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));

		expect(writeText.mock.calls).toEqual([
			["example-backups"],
			["one.txt\ntwo.txt"],
			["s3://example-backups/one.txt\ns3://example-backups/two.txt"],
		]);
	});

	it("announces and disables folder-size work already in progress", () => {
		const folder: ObjectRow = { id: "prefix:archives/", type: "prefix", key: "archives/", displayName: "archives" };
		seedSelection(undefined, folder);
		const source = dialogSourceFromTab(getRendererActiveTab())!;
		setFolderSizePrefixRequests(() => [{ batchId: 1, key: folder.key, requestId: 2, rowId: folder.id, source }]);

		render(
			<TooltipProvider>
				<SelectionInspectorCopyActions bucket={source.bucket} />
			</TooltipProvider>,
		);

		const calculate = screen.getByRole("button", { name: "Calculate Folder Size" });
		expect(calculate).toHaveAttribute("aria-disabled", "true");
		expect(calculate).toHaveAttribute("aria-busy", "true");
		expect(calculate).toHaveAccessibleDescription("Already calculating.");
		expect(calculate).toHaveClass("aria-disabled:opacity-50");
	});
});

function setActiveTabBucket(bucket: string | undefined): void {
	setRendererSnapshot(
		(current) =>
			current && {
				...current,
				state: { ...current.state, tabs: current.state.tabs.map((tab) => ({ ...tab, bucket })) },
			},
	);
}
