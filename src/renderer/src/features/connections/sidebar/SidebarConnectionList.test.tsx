/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { ConnectionId } from "../../../../../shared/types.js";
import { SidebarProvider } from "../../../components/ui/sidebar.js";
import { TooltipProvider } from "../../../components/ui/tooltip.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { makeConnection } from "../../../test/connectionSnapshotTestFixtures.js";
import { SidebarConnectionList } from "./SidebarConnectionList.js";
import { SidebarConnectionSection } from "./SidebarConnectionSection.js";

function seedWorkspace(): BuckyApi {
	setRendererSnapshot(makeSnapshot(makeState()));
	return installMockApi();
}

afterEach(() => {
	cleanup();
});

describe("SidebarConnectionList", () => {
	it("renders connection row status and dispatches selection by id", async () => {
		const api = seedWorkspace();
		const user = userEvent.setup();

		render(
			<SidebarProvider>
				<SidebarConnectionList
					rows={[
						{
							active: true,
							credentialSummary: "B2...TEST",
							displayName: "Archive",
							id: "connection-archive" as ConnectionId,
							providerSummary: "Backblaze B2 S3 · us-west-004",
							status: "loading",
						},
						{
							active: false,
							credentialSummary: "AKIA...TEST",
							displayName: "Audit",
							errorDetail: "Provider denied validation.",
							id: "connection-audit" as ConnectionId,
							providerSummary: "AWS S3 · us-east-1",
							status: "error",
						},
					]}
				/>
			</SidebarProvider>,
		);

		const archive = screen.getByRole("button", { name: "Select connection Archive" });
		const audit = screen.getByRole("button", { name: "Select connection Audit" });
		expect(archive).toHaveAttribute("data-active", "");
		expect(archive).toHaveAttribute("data-size", "default");
		expect(archive).toHaveAttribute("aria-busy", "true");
		expect(archive).toHaveTextContent("Backblaze B2 S3 · us-west-004 · B2...TEST");
		expect(audit).toHaveTextContent("Provider denied validation.");
		expect(audit).toHaveAttribute("data-size", "lg");
		expect(screen.getByText("Testing")).toHaveAttribute("data-slot", "badge");
		expect(screen.getByText("Error")).toHaveAttribute("data-variant", "destructive");
		expect(archive).toHaveAccessibleDescription("Backblaze B2 S3 · us-west-004 · B2...TEST Testing");
		expect(audit).toHaveAccessibleDescription("AWS S3 · us-east-1 · AKIA...TEST · Provider denied validation. Error");
		const archiveDescriptionIds = archive.getAttribute("aria-describedby")?.split(" ") ?? [];
		expect(archiveDescriptionIds).toHaveLength(2);
		expect(document.getElementById(archiveDescriptionIds[0] ?? "")).toHaveTextContent(
			"Backblaze B2 S3 · us-west-004 · B2...TEST",
		);
		expect(document.getElementById(archiveDescriptionIds[1] ?? "")).toHaveTextContent("Testing");
		const create = screen.getByRole("button", { name: "New connection" });
		expect(create).toHaveAttribute("data-slot", "sidebar-menu-button");
		expect(create).toHaveAttribute("data-connection-dialog-opener", "sidebar");

		await user.click(create);
		expect(getDialogState()).toEqual({ kind: "connection" });

		await user.click(audit);
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId: "connection-audit" }),
		);
	});

	it("announces a pending switch, suppresses its repeat activation, and leaves alternatives usable", async () => {
		const api = seedWorkspace();
		const user = userEvent.setup();

		render(
			<SidebarProvider>
				<SidebarConnectionList
					rows={[
						{
							active: false,
							credentialSummary: "B2...TEST",
							displayName: "Archive",
							id: "connection-archive" as ConnectionId,
							providerSummary: "Backblaze B2 S3 · us-west-004",
							status: "verified",
							switching: true,
						},
						{
							active: true,
							credentialSummary: "AKIA...TEST",
							displayName: "AWS",
							id: "connection-aws" as ConnectionId,
							providerSummary: "AWS S3 · us-east-1",
							status: "verified",
						},
					]}
				/>
			</SidebarProvider>,
		);

		const pending = screen.getByRole("button", { name: "Select connection Archive" });
		expect(pending).toHaveAttribute("aria-busy", "true");
		expect(pending).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("status")).toHaveTextContent("Switching");

		pending.focus();
		await user.keyboard(" ");
		await user.keyboard("{Enter}");
		await user.click(pending);
		expect(api.updateTab).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Select connection AWS" }));
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ connectionId: "connection-aws" }));
	});

	it("exposes a full-width creation action when the connection list is empty", async () => {
		seedWorkspace();
		const user = userEvent.setup();

		render(
			<SidebarProvider>
				<SidebarConnectionList rows={[]} />
			</SidebarProvider>,
		);

		const create = screen.getByRole("button", { name: "New connection" });
		expect(create).toHaveAttribute("data-slot", "sidebar-menu-button");
		expect(create).toHaveAttribute("data-size", "lg");
		await user.click(create);
		expect(getDialogState()).toEqual({ kind: "connection" });
	});
});

describe("SidebarConnectionSection", () => {
	it("renders a count badge and preserves named connection actions", async () => {
		const activeConnection = makeConnection();
		const api = seedWorkspace();
		const user = userEvent.setup();

		render(
			<TooltipProvider>
				<SidebarProvider>
					<SidebarConnectionSection activeConnection={activeConnection} connections={[activeConnection]} />
				</SidebarProvider>
			</TooltipProvider>,
		);

		expect(screen.getByLabelText("Connection count: 1")).toHaveAttribute("data-slot", "badge");
		expect(screen.getByLabelText("Connection count: 1")).toHaveTextContent("1");

		const edit = screen.getByRole("button", { name: "Edit active connection" });
		expect(edit).toHaveAttribute("type", "button");
		expect(edit).not.toHaveAttribute("title");

		const create = screen.getByRole("button", { name: "New connection" });
		expect(create).toHaveAttribute("type", "button");
		expect(create).not.toHaveAttribute("title");

		await user.click(edit);
		expect(getDialogState()).toEqual({
			kind: "connection",
			connection: activeConnection,
			validation: activeConnection.lastValidation,
		});

		await user.click(create);
		expect(getDialogState()).toEqual({ kind: "connection" });

		await user.click(screen.getByRole("button", { name: "Select connection AWS" }));
		expect(api.updateTab).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ connectionId: activeConnection.id }),
		);
	});
});
