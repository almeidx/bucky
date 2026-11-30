/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { getDialogState } from "../../../state/dialogStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { makeConnection } from "../../../test/connectionSnapshotTestFixtures.js";
import { SidebarBucketNotice } from "./SidebarBucketNotice.js";

afterEach(() => {
	cleanup();
});

describe("SidebarBucketNotice", () => {
	it("announces initial loading without duplicating the visible skeletons", () => {
		render(
			<SidebarBucketNotice
				notice={{
					kind: "loading",
					message: "Loading buckets.",
					refreshing: false,
					showRetry: false,
				}}
			/>,
		);

		const notice = screen.getByRole("status");
		expect(notice).toHaveTextContent("Loading buckets.");
		expect(notice).toHaveClass("sr-only");
		expect(notice).not.toHaveAttribute("data-slot", "alert");
		expect(notice.querySelector('[data-slot="spinner"]')).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Retry bucket refresh" })).not.toBeInTheDocument();
	});

	it("renders retained refresh as one polite spinner status", () => {
		render(
			<SidebarBucketNotice
				notice={{
					kind: "loading",
					message: "Refreshing buckets; current results remain available.",
					refreshing: true,
					showRetry: false,
				}}
			/>,
		);

		const notice = screen.getByRole("status");
		expect(within(notice).getByText(/Refreshing buckets/u)).toBeInTheDocument();
		expect(notice).not.toHaveClass("sr-only");
		expect(notice.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
	});

	it("renders an assertive failure alert and retries the active connection", async () => {
		const activeConnection = makeConnection();
		setRendererSnapshot(makeSnapshot(makeState()));
		const api = installMockApi();
		const user = userEvent.setup();

		render(
			<>
				<button data-bucket-actions-trigger type="button">
					Bucket actions
				</button>
				<SidebarBucketNotice
					activeConnection={activeConnection}
					notice={{
						kind: "error",
						message: "Bucket discovery denied.",
						recovery: "Add a bucket manually when ListBuckets is unavailable.",
						refreshing: false,
						showRetry: true,
						title: "Bucket discovery failed",
					}}
				/>
			</>,
		);

		const notice = screen.getByRole("alert");
		expect(within(notice).getByText("Bucket discovery failed")).toHaveAttribute("data-slot", "alert-title");
		expect(within(notice).getByText("Bucket discovery denied.").parentElement).toHaveAttribute(
			"data-slot",
			"alert-description",
		);
		expect(within(notice).getByText(/ListBuckets is unavailable/u)).toBeInTheDocument();
		expect(within(notice).getByText("Bucket discovery denied.").parentElement).toHaveClass(
			"break-words",
			"[overflow-wrap:anywhere]",
		);

		await user.click(within(notice).getByRole("button", { name: "Edit connection" }));
		expect(getDialogState()).toEqual({
			kind: "connection",
			connection: activeConnection,
			validation: activeConnection.lastValidation,
		});

		const retry = within(notice).getByRole("button", { name: "Retry bucket refresh" });
		expect(retry).toHaveAttribute("data-slot", "button");
		await user.click(retry);

		expect(api.listBuckets).toHaveBeenCalledExactlyOnceWith(activeConnection.id);
		expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus();

		await user.click(within(notice).getByRole("button", { name: "Add manual bucket" }));
		expect(getDialogState()).toMatchObject({ kind: "manual-bucket", bucket: "", origin: "sidebar" });
	});
});
