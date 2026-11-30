/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { TooltipProvider } from "../../../components/ui/tooltip.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import { setLoadAllRequest } from "../../../state/requestLifecycleStore.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";

function renderLoadStatus(filterText: string, page: Partial<ObjectPageState>): void {
	render(
		<TooltipProvider delay={0}>
			<WorkspaceToolbarLoadStatus
				filterText={filterText}
				page={{ fullyLoaded: true, isTruncated: false, loading: false, rows: [], status: "End of prefix.", ...page }}
			/>
		</TooltipProvider>,
	);
}

function rows(count: number): ObjectRow[] {
	return Array.from({ length: count }, (_, index) => ({
		displayName: `item-${index.toString()}.txt`,
		id: `object:item-${index.toString()}.txt`,
		key: `item-${index.toString()}.txt`,
		type: "object",
	}));
}

describe("WorkspaceToolbarLoadStatus", () => {
	it.each(["", "   "])(
		"offers a manual load-all with its cost estimate for a partial page (filter %j)",
		async (filterText) => {
			renderLoadStatus(filterText, { fullyLoaded: false, isTruncated: true, rows: rows(3) });

			const loadAll = screen.getByRole("button", { name: "Load all rows" });
			expect(loadAll).toBeEnabled();
			expect(loadAll).toHaveAttribute("aria-busy", "false");
			expect(loadAll).not.toHaveAccessibleDescription();

			await userEvent.setup().hover(loadAll);
			expect(
				await screen.findByText("About 1,003 objects, 2 LIST requests, and 313.4 KiB RAM may be needed."),
			).toBeInTheDocument();
		},
	);

	it("explains that a filter only searches loaded rows when the page is partial", async () => {
		renderLoadStatus("readme", { fullyLoaded: false, isTruncated: true, rows: rows(1_200) });

		const loadAll = screen.getByRole("button", { name: "Load all rows to expand filter results" });
		expect(loadAll).toHaveAccessibleDescription(
			"Filter searches loaded rows only. Load all rows to include any remaining matches.",
		);

		await userEvent.setup().hover(loadAll);
		expect(
			await screen.findByText(
				"Filter searches loaded rows only. About 4,800 objects, 5 LIST requests, and 1.46 MiB RAM may be needed.",
			),
		).toBeInTheDocument();
	});

	it("offers nothing for a complete page", () => {
		renderLoadStatus("readme", { fullyLoaded: true, rows: rows(4) });

		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("turns into a cancel action while loading all, and locks it while canceling", () => {
		setLoadAllRequest({ canceling: false, loadedCount: 5, requestId: "load-all-1" });
		renderLoadStatus("", { loading: true, rows: rows(5) });

		const cancel = screen.getByRole("button", { name: "Cancel load all rows" });
		expect(cancel).toHaveTextContent("Cancel load all");
		expect(cancel).toHaveAttribute("aria-busy", "true");
		expect(cancel).not.toHaveAttribute("aria-disabled", "true");
	});

	it("keeps the canceling action focusable but disabled", () => {
		setLoadAllRequest({ canceling: true, loadedCount: 5, requestId: "load-all-1" });
		renderLoadStatus("", { loading: true, rows: rows(5) });

		const canceling = screen.getByRole("button", { name: "Canceling load all rows" });
		expect(canceling).toHaveTextContent("Canceling");
		expect(canceling).toHaveAttribute("aria-disabled", "true");
	});
});
