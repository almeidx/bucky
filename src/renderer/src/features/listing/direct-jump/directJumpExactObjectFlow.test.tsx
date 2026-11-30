/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError, DirectJumpResult, HeadObjectDetails } from "../../../../../shared/types.js";
import { makeManifestDetails } from "../../../test/appTestFixtures.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

const exactObjectBucket = "reports";
const exactObjectKey = "archive/report.csv";
const exactObjectPath = "s3://reports/archive/report.csv";
const exactObjectPrefix = "archive/";

type DirectJump = Pick<BuckyApi, "directJump">["directJump"];
type HeadObject = Pick<BuckyApi, "headObject">["headObject"];
type ExactObjectJumpApiOverrides = Partial<Pick<BuckyApi, "directJump" | "headObject" | "listBuckets">>;

async function renderExactObjectJump(options: { api?: ExactObjectJumpApiOverrides } = {}) {
	const { api } = await renderWithMockApi({
		api: {
			directJump: exactObjectDirectJump(),
			headObject: exactObjectHeadObject(),
			...options.api,
		},
	});
	const user = userEvent.setup();

	await screen.findByText("manifest.json");

	return { api, user };
}

async function submitExactObjectJump(user: UserEvent): Promise<void> {
	await user.type(screen.getByLabelText("Path or S3 URI"), `${exactObjectPath}{Enter}`);
}

async function expectReportsBucketActiveAndVerified(): Promise<void> {
	const reportsBucket = await screen.findByRole("button", { name: "Open bucket reports" });

	expect(reportsBucket).toHaveAttribute("aria-current", "page");
	expect(within(reportsBucket).getByText("pinned")).toBeInTheDocument();
	expect(
		within(reportsBucket.closest('[data-slot="sidebar-menu-item"]') as HTMLElement).getByLabelText(
			"Bucket status: verified",
		),
	).toHaveTextContent("verified");
}

function exactObjectDirectJump() {
	return vi.fn<DirectJump>(async () => exactObjectDirectJumpResult());
}

function exactObjectHeadObject() {
	return vi.fn<HeadObject>(async () => exactObjectDetails());
}

function exactObjectDirectJumpResult(): DirectJumpResult {
	return {
		bucket: exactObjectBucket,
		prefix: exactObjectPrefix,
		selectedKey: exactObjectKey,
		treatedAs: "object",
		rows: {
			bucket: exactObjectBucket,
			prefix: exactObjectPrefix,
			rows: [
				{
					id: `object:${exactObjectKey}`,
					type: "object",
					key: exactObjectKey,
					displayName: "report.csv",
					size: 256,
				},
			],
			isTruncated: false,
			loadedCount: 1,
			statusMessage: "End of prefix.",
		},
	};
}

function exactObjectDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
	return {
		bucket: exactObjectBucket,
		key: exactObjectKey,
		escapedKey: exactObjectKey,
		s3Uri: exactObjectPath,
		size: 256,
		contentType: "text/csv",
		metadata: {},
		...patch,
	};
}

type ListBuckets = Pick<BuckyApi, "listBuckets">["listBuckets"];

const resolvedTab = expect.objectContaining({
	bucket: exactObjectBucket,
	prefix: exactObjectPrefix,
	selectedKeys: [exactObjectKey],
});

describe("direct jump exact object flow", () => {
	installAppTestHooks();

	it("loads inspector details after an exact-object direct jump", async () => {
		const { api, user } = await renderExactObjectJump();

		await submitExactObjectJump(user);

		await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(resolvedTab));
		await waitFor(() =>
			expect(api.headObject).toHaveBeenCalledWith(connectionId, exactObjectBucket, exactObjectKey, false),
		);
		await expectReportsBucketActiveAndVerified();
		await user.click(screen.getByRole("button", { name: "Object address" }));
		expect(await screen.findByText(exactObjectPath)).toBeInTheDocument();
	});

	it("clears stale inspector details when exact-object direct jump details fail", async () => {
		const detailsError: NormalizedError = {
			category: "access-denied",
			title: "Permission denied",
			message: "The provider denied head object.",
			hint: "Check that the credentials allow s3:GetObject for the object key.",
		};
		const headObject = vi
			.fn<HeadObject>()
			.mockResolvedValueOnce(makeManifestDetails())
			.mockRejectedValueOnce(detailsError);
		const { api, user } = await renderExactObjectJump({
			api: { directJump: exactObjectDirectJump(), headObject },
		});

		await user.click(screen.getByText("manifest.json"));
		expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

		await submitExactObjectJump(user);

		expect(await screen.findByRole("alert")).toHaveTextContent("The provider denied head object.");
		expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(exactObjectPrefix);
		expect(screen.getByRole("rowheader", { name: "report.csv" })).toBeInTheDocument();
		await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(resolvedTab));
	});

	it("keeps a direct-jump bucket visible when bucket discovery fails", async () => {
		const listBuckets = vi.fn<ListBuckets>(async () => {
			throw new Error("Bucket discovery denied.");
		});
		const { api, user } = await renderExactObjectJump({ api: { listBuckets } });

		await submitExactObjectJump(user);

		await waitFor(() => expect(api.listBuckets).toHaveBeenCalledTimes(2));
		await expectReportsBucketActiveAndVerified();
		await user.click(screen.getByRole("button", { name: "Object address" }));
		expect(await screen.findByText(exactObjectPath)).toBeInTheDocument();
		expect(screen.queryByText("Bucket discovery denied.")).not.toBeInTheDocument();
	});
});
