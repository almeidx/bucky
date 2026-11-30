/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState } from "../../../../../shared/types.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

type ListBuckets = BuckyApi["listBuckets"];
type ListPrefix = BuckyApi["listPrefix"];
type CrossBucketListBuckets = ReturnType<typeof successfulReportsBucketDiscovery>;

function reportsBackHistoryState(): Partial<BrowseTabState> {
	return {
		bucket: "reports",
		prefix: "archive/",
		historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
		historyForward: [],
		loaded: true,
	};
}

function exampleForwardHistoryState(): Partial<BrowseTabState> {
	return {
		bucket: "example-backups",
		prefix: "",
		historyBack: [],
		historyForward: [{ connectionId, bucket: "reports", prefix: "archive/" }],
		loaded: true,
	};
}

function successfulReportsBucketDiscovery() {
	return vi.fn<ListBuckets>(async () => [{ name: "reports", status: "verified", manuallyPinned: false }]);
}

function discoveryDeniedBucketList() {
	return vi.fn<ListBuckets>(async () => {
		throw new Error("Bucket discovery denied.");
	});
}

function crossBucketHistoryListPrefix() {
	return vi.fn<ListPrefix>(async (request) => ({
		bucket: request.bucket,
		prefix: request.prefix,
		rows:
			request.bucket === "reports"
				? [
						{
							id: "object:archive/quarter.csv",
							type: "object" as const,
							key: "archive/quarter.csv",
							displayName: "quarter.csv",
							size: 128,
						},
					]
				: [
						{
							id: "object:manifest.json",
							type: "object" as const,
							key: "manifest.json",
							displayName: "manifest.json",
							size: 3481,
						},
					],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	}));
}

function resetCrossBucketHistoryMocks({
	api,
	listBuckets,
	listPrefix,
}: {
	api: BuckyApi;
	listBuckets: CrossBucketListBuckets;
	listPrefix: ReturnType<typeof crossBucketHistoryListPrefix>;
}): void {
	vi.mocked(api.updateTab).mockClear();
	listBuckets.mockClear();
	listPrefix.mockClear();
}

async function renderCrossBucketHistoryAt(
	state: Partial<BrowseTabState>,
	listBuckets: CrossBucketListBuckets,
	initialRow: string,
): Promise<{
	api: BuckyApi;
	listBuckets: CrossBucketListBuckets;
	listPrefix: ReturnType<typeof crossBucketHistoryListPrefix>;
	user: UserEvent;
}> {
	const listPrefix = crossBucketHistoryListPrefix();
	const { api } = await renderWithMockApi({ state, api: { listBuckets, listPrefix } });
	const user = userEvent.setup();

	await screen.findByText(initialRow);
	await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
	resetCrossBucketHistoryMocks({ api, listBuckets, listPrefix });

	return { api, listBuckets, listPrefix, user };
}

describe("browser cross-bucket history flow", () => {
	installAppTestHooks();

	it("keeps the bucket sidebar coherent when history navigation crosses buckets", async () => {
		const { api, listBuckets, listPrefix, user } = await renderCrossBucketHistoryAt(
			reportsBackHistoryState(),
			successfulReportsBucketDiscovery(),
			"quarter.csv",
		);

		await user.click(screen.getByLabelText("Back"));

		await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
		await waitFor(() =>
			expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ bucket: "example-backups", prefix: "" })),
		);
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					bucket: "example-backups",
					prefix: "",
					historyBack: [],
					historyForward: [
						expect.objectContaining({
							connectionId,
							bucket: "reports",
							prefix: "archive/",
						}),
					],
				}),
			),
		);
		const exampleBucket = await screen.findByRole("button", {
			name: "Open bucket example-backups",
		});
		expect(exampleBucket).toHaveAttribute("aria-current", "page");
		expect(screen.getByRole("button", { name: "Open bucket reports" })).not.toHaveAttribute("aria-current");
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
		expect(screen.getByLabelText("Forward")).toBeEnabled();
		expect(await screen.findByText("manifest.json")).toBeInTheDocument();
	});

	it("keeps forward history usable across buckets when bucket discovery fails", async () => {
		const { api, listBuckets, listPrefix, user } = await renderCrossBucketHistoryAt(
			exampleForwardHistoryState(),
			discoveryDeniedBucketList(),
			"manifest.json",
		);

		await user.click(screen.getByLabelText("Forward"));

		await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
		await waitFor(() =>
			expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ bucket: "reports", prefix: "archive/" })),
		);
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					bucket: "reports",
					prefix: "archive/",
					historyBack: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "",
						}),
					],
					historyForward: [],
				}),
			),
		);
		const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });
		expect(reportsBucket).toHaveAttribute("aria-current", "page");
		expect(within(reportsBucket).getByText("pinned")).toBeInTheDocument();
		expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(screen.getByLabelText("Back")).toBeEnabled();
		expect(await screen.findByText("quarter.csv")).toBeInTheDocument();
	});
});
