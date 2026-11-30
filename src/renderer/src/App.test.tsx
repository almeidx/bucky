/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
	connectionId,
	installAppTestHooks,
	makeSnapshot,
	makeState,
	renderWithMockApi,
} from "./test/appTestHarness.js";

describe("Bucky renderer", () => {
	installAppTestHooks();

	it("boots into the ready explorer shell and loads selected object details", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();

		await screen.findByText("Connections");
		expect(document.querySelector('[data-slot="sidebar-wrapper"].app-shell')).toBeInstanceOf(HTMLElement);
		expect(document.querySelector('main[data-slot="sidebar-inset"]')).toBeInstanceOf(HTMLElement);
		expect(document.querySelector("main.boot")).not.toBeInTheDocument();

		const sidebar = document.querySelector(".sidebar");
		expect(sidebar).toBeInstanceOf(HTMLElement);
		expect(within(sidebar as HTMLElement).getByText("Connections")).toBeInTheDocument();
		expect(screen.getByLabelText("Connection count: 1")).toHaveTextContent("1");
		expect((await screen.findAllByText("example-backups")).length).toBeGreaterThan(0);
		expect(screen.getByLabelText("Bucket count: 1")).toHaveTextContent("1");

		const objectList = screen.getByRole("grid", { name: "Object list" });
		expect(within(objectList).getByText("manifest.json")).toBeInTheDocument();
		expect(within(objectList).getByText("JSON file")).toBeInTheDocument();

		const browserStatus = screen.getByLabelText("Browser status");
		expect(within(browserStatus).getByText("3 items")).toBeInTheDocument();
		expect(within(browserStatus).getByText("No selection")).toBeInTheDocument();

		await user.click(within(objectList).getByText("manifest.json"));

		await waitFor(() =>
			expect(api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", false),
		);
		expect(within(browserStatus).getByText("1 selected")).toBeInTheDocument();
		expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
	});

	it("preserves retry context while pending and focuses the recovered shell", async () => {
		const recovery = Promise.withResolvers<ReturnType<typeof makeSnapshot>>();
		const recoveredSnapshot = makeSnapshot(makeState());
		const snapshot = vi
			.fn<() => Promise<ReturnType<typeof makeSnapshot>>>()
			.mockRejectedValueOnce(new Error("The saved application state could not be read from disk."))
			.mockImplementationOnce(() => recovery.promise);
		const user = userEvent.setup();
		await renderWithMockApi({ api: { snapshot } });

		const retry = await screen.findByRole("button", { name: "Retry startup" });
		expect(retry).toHaveFocus();
		await user.keyboard("{Enter}");

		expect(screen.getByRole("alert")).toHaveTextContent("The saved application state could not be read from disk.");
		expect(screen.getByRole("button", { name: "Retrying…" })).toBeDisabled();

		await act(async () => recovery.resolve(recoveredSnapshot));

		const pathInput = await screen.findByLabelText("Path or S3 URI");
		await waitFor(() => expect(pathInput).toHaveFocus());
		expect(snapshot).toHaveBeenCalledTimes(2);
	});

	it("focuses the sidebar's new-connection button when a retry recovers into first run", async () => {
		const firstRunSnapshot = makeSnapshot(makeState({ connectionId: undefined, bucket: undefined }));
		firstRunSnapshot.config = { ...firstRunSnapshot.config, connections: [] };
		const snapshot = vi
			.fn<() => Promise<ReturnType<typeof makeSnapshot>>>()
			.mockRejectedValueOnce(new Error("The saved application state could not be read from disk."))
			.mockResolvedValueOnce(firstRunSnapshot);
		const user = userEvent.setup();
		await renderWithMockApi({ api: { snapshot } });

		await user.click(await screen.findByRole("button", { name: "Retry startup" }));

		const newConnection = await screen.findByRole("button", { name: "New connection" });
		await waitFor(() => expect(newConnection).toHaveFocus());
	});
});
