/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { ConnectionId } from "../../../../../shared/types.js";
import { SidebarProvider } from "../../../components/ui/sidebar.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { SidebarConnectionList } from "./SidebarConnectionList.js";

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
		expect(archive).toHaveAttribute("aria-busy", "true");
		expect(archive).toHaveTextContent("Backblaze B2 S3 · us-west-004 · B2...TEST");
		expect(audit).toHaveTextContent("Provider denied validation.");
		expect(archive).toHaveAccessibleDescription("Backblaze B2 S3 · us-west-004 · B2...TEST Testing");
		expect(audit).toHaveAccessibleDescription("AWS S3 · us-east-1 · AKIA...TEST · Provider denied validation. Error");
		const create = screen.getByRole("button", { name: "New connection" });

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
});
