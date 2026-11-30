/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DiagnosticsEntriesList } from "./DiagnosticsEntriesList.js";
import type { DiagnosticEntryModel } from "./diagnosticsPanelModel.js";

describe("DiagnosticsEntriesList", () => {
	it("keeps summaries visible and reveals details with a keyboard disclosure", async () => {
		render(<DiagnosticsEntriesList entries={entries()} />);
		const user = userEvent.setup();

		const list = screen.getByRole("list", { name: "Diagnostic entries" });
		expect(document.querySelectorAll('[data-slot="scroll-area"]')).toHaveLength(1);
		expect(list).toHaveAttribute("data-slot", "item-group");
		expect(within(list).getByRole("listitem", { name: /List prefix.+2026/u })).toHaveAttribute("data-slot", "item");
		expect(within(list).getByText("List prefix")).toBeInTheDocument();
		expect(within(list).getByText(/2026/u).closest("time")).toHaveAttribute("datetime", "2026-06-21T00:00:00.000Z");
		expect(within(list).getByText("The provider denied list prefix.")).toBeInTheDocument();
		expect(within(list).queryByText("Endpoint")).not.toBeInTheDocument();
		expect(within(list).queryByText(/Authorization/u)).not.toBeInTheDocument();

		const trigger = within(list).getByRole("button", {
			name: /Toggle details for List prefix at/u,
		});
		trigger.focus();
		await user.keyboard("{Enter}");

		expect(trigger).toHaveAttribute("aria-expanded", "true");
		expect(within(list).getByText("Endpoint")).toBeInTheDocument();
		expect(within(list).getByText("https://s3.amazonaws.com")).toBeInTheDocument();
		expect(
			within(list)
				.getByText(/Authorization/u)
				.closest("pre"),
		).toBeInTheDocument();

		await user.keyboard("{Enter}");
		expect(trigger).toHaveAttribute("aria-expanded", "false");
		expect(trigger).toHaveFocus();
	});

	it("uses the shared empty state while preserving the diagnostic list landmark", () => {
		render(<DiagnosticsEntriesList entries={[]} />);

		const list = screen.getByRole("list", { name: "Diagnostic entries" });
		expect(within(list).queryAllByRole("listitem")).toHaveLength(0);
		expect(screen.getByText("No diagnostics yet")).toHaveAttribute("data-slot", "empty-title");
		expect(screen.getByText("Warnings from this session will appear here.")).toHaveAttribute(
			"data-slot",
			"empty-description",
		);
		expect(document.querySelector('[data-slot="empty"]')).toBeInTheDocument();
	});
});

function entries(): DiagnosticEntryModel[] {
	return [
		{
			accessibleName: "List prefix at Jun 21, 2026, 12:00:00.000 AM UTC, entry 1",
			at: "2026-06-21T00:00:00.000Z",
			details: [
				{ label: "Endpoint", value: "https://s3.amazonaws.com" },
				{ label: "HTTP status", value: "403" },
			],
			formattedAt: "Jun 21, 2026, 12:00:00.000 AM UTC",
			id: "diag_1",
			message: "The provider denied list prefix.",
			operation: "list-prefix",
			operationLabel: "List prefix",
			raw: '{"Authorization":"[REDACTED]"}',
		},
	];
}
