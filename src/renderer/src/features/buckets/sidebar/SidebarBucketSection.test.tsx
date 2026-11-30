/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import type { BucketSummary } from "../../../../../shared/types.js";
import { SidebarProvider } from "../../../components/ui/sidebar.js";
import { contextMenuStore } from "../../../state/contextMenuStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { makeConnection } from "../../../test/connectionSnapshotTestFixtures.js";
import { SidebarBucketSection } from "./SidebarBucketSection.js";

type SectionProps = ComponentProps<typeof SidebarBucketSection>;

function renderSection(props: SectionProps): void {
	render(
		<SidebarProvider>
			<SidebarBucketSection {...props} />
		</SidebarProvider>,
	);
}

function bucket(name: string, patch: Partial<BucketSummary> = {}): BucketSummary {
	return { manuallyPinned: false, name, status: "verified", ...patch };
}

function bucketButton(name: string): HTMLElement {
	return screen.getByRole("button", { name: `Open bucket ${name}` });
}

function menuItemOf(trigger: HTMLElement): HTMLElement {
	return trigger.closest('[data-slot="sidebar-menu-item"]') as HTMLElement;
}

describe("SidebarBucketSection", () => {
	it("announces the bucket count and marks only the active and the opening bucket", () => {
		renderSection({
			activeTab: makeState({ bucket: "logs" }).tabs[0],
			buckets: [bucket("example-backups"), bucket("logs"), bucket("reports")],
			openingBucket: "reports",
		});

		expect(screen.getByLabelText("Bucket count: 3")).toHaveAttribute("role", "status");
		expect(bucketButton("example-backups")).not.toHaveAttribute("aria-current");
		expect(bucketButton("logs")).toHaveAttribute("aria-current", "page");
		expect(bucketButton("logs")).not.toHaveAttribute("aria-busy");
		expect(bucketButton("reports")).toHaveAttribute("aria-busy", "true");
		expect(screen.queryByText("No buckets found")).not.toBeInTheDocument();
	});

	it("composes the supporting pin and region summary and the status badge into one description", () => {
		renderSection({
			buckets: [bucket("manual-archive", { manuallyPinned: true, region: "us-west-2", status: "unverified" })],
		});

		const pinnedBucket = bucketButton("manual-archive");
		expect(pinnedBucket).toHaveTextContent("pinned · us-west-2");
		expect(pinnedBucket).toHaveAccessibleDescription("pinned · us-west-2 not verified");
		const descriptionIds = pinnedBucket.getAttribute("aria-describedby")?.split(" ") ?? [];
		expect(descriptionIds).toHaveLength(2);
		expect(document.getElementById(descriptionIds[0] ?? "")).toHaveTextContent("pinned · us-west-2");
		const status = within(menuItemOf(pinnedBucket)).getByLabelText("Bucket status: not verified");
		expect(status).toHaveTextContent("not verified");
		expect(status.querySelector('[data-bucket-status-icon="unverified"]')).toBeVisible();
	});

	it("describes buckets without supporting context by status alone, keeping provider error text out of the row", () => {
		renderSection({
			buckets: [
				bucket("blocked-data", {
					error: {
						category: "access-denied",
						hint: "Check the bucket policy.",
						message: "Access denied while validating bucket.",
						title: "Access denied",
					},
					status: "error",
				}),
				bucket("plain-data"),
			],
		});

		const errorBucket = bucketButton("blocked-data");
		expect(errorBucket).not.toHaveTextContent("Access denied while validating bucket.");
		expect(errorBucket).toHaveAccessibleDescription("error");
		const errorStatus = within(menuItemOf(errorBucket)).getByLabelText("Bucket status: error");
		expect(errorStatus).toHaveTextContent("error");
		expect(errorStatus.querySelector('[data-bucket-status-icon="error"]')).toBeVisible();

		const plainBucket = bucketButton("plain-data");
		expect(plainBucket).toHaveAccessibleDescription("verified");
		expect(plainBucket.getAttribute("aria-describedby")?.split(" ")).toHaveLength(1);
		expect(
			within(menuItemOf(plainBucket))
				.getByLabelText("Bucket status: verified")
				.querySelector('[data-bucket-status-icon="verified"]'),
		).toBeVisible();
	});

	it("hides the count behind skeletons while the first load is pending", () => {
		renderSection({
			activeConnection: makeConnection(),
			buckets: [],
			bucketListNotice: { kind: "loading", message: "Loading buckets." },
		});

		expect(screen.queryByLabelText(/Bucket count:/u)).not.toBeInTheDocument();
		expect(screen.getByText("Loading buckets.")).toHaveClass("sr-only");
		expect(document.querySelectorAll('[data-slot="sidebar-menu-skeleton"]')).toHaveLength(3);
		expect(screen.queryByText("No buckets found")).not.toBeInTheDocument();
	});

	it("keeps the rows and their count, without announcing it, while a refresh is pending", () => {
		renderSection({
			activeConnection: makeConnection(),
			buckets: [bucket("existing")],
			bucketListNotice: { kind: "loading", message: "Refreshing buckets.", refreshing: true },
		});

		expect(screen.getByLabelText("Bucket count: 1")).not.toHaveAttribute("role");
		expect(screen.getByText("Refreshing buckets; current results remain available.")).toBeInTheDocument();
		expect(bucketButton("existing")).toBeInTheDocument();
	});

	it("offers a retry for a failed load only when there is a connection to retry against", () => {
		const bucketListNotice = {
			kind: "error" as const,
			message: "Bucket discovery denied.",
			title: "Bucket discovery failed",
		};
		renderSection({ activeConnection: makeConnection(), buckets: [], bucketListNotice });

		const notice = screen.getByRole("alert");
		expect(notice).toHaveTextContent("Bucket discovery failed");
		expect(notice).toHaveTextContent("Bucket discovery denied.");
		expect(within(notice).getByRole("button", { name: "Retry bucket refresh" })).toBeInTheDocument();
		expect(screen.queryByText("No buckets found")).not.toBeInTheDocument();
	});

	it("omits the retry when no connection is active", () => {
		renderSection({
			buckets: [],
			bucketListNotice: { kind: "error", message: "Bucket discovery denied." },
		});

		expect(screen.getByRole("alert")).toHaveTextContent("Bucket discovery denied.");
		expect(screen.queryByRole("button", { name: "Retry bucket refresh" })).not.toBeInTheDocument();
	});

	it("shows no empty state without an active connection", () => {
		renderSection({ buckets: [] });

		expect(screen.getByLabelText("Bucket count: 0")).toHaveAttribute("role", "status");
		expect(screen.queryByText("No buckets found")).not.toBeInTheDocument();
	});

	it("shows the empty state once an active connection has no buckets", () => {
		renderSection({ activeConnection: makeConnection(), buckets: [] });

		expect(screen.getByLabelText("Bucket count: 0")).toHaveAttribute("role", "status");
		expect(screen.getByText("No buckets found")).toBeInTheDocument();
	});
});

describe("sidebar bucket keyboard context menu", () => {
	async function pressOnBucket(keys: string): Promise<void> {
		setRendererSnapshot(makeSnapshot(makeState()));
		renderSection({ buckets: [bucket("example-backups")] });
		const button = bucketButton("example-backups");
		button.getBoundingClientRect = () => ({ left: 80, top: 120, height: 40 }) as DOMRect;
		button.focus();
		await userEvent.setup().keyboard(keys);
	}

	it.each([
		["the ContextMenu key", "{ContextMenu}"],
		["Shift+F10", "{Shift>}{F10}{/Shift}"],
	])("opens the bucket menu beside the row for %s", async (_name, keys) => {
		await pressOnBucket(keys);

		expect(contextMenuStore.state.bucketContextMenu).toMatchObject({
			bucket: { name: "example-backups" },
			source: { connectionId, tabId },
			x: 104,
			y: 140,
		});
	});

	it("leaves a plain F10 alone", async () => {
		await pressOnBucket("{F10}");

		expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
	});
});
