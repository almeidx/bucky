/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import type { NormalizedError, RendererSnapshot } from "../../../../shared/types.js";
import { setInspector } from "../../state/objectDetailsStore.js";
import {
	connectionId,
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeSnapshot,
	makeState,
	renderWithMockApi,
} from "../../test/appTestHarness.js";

function getInspectorView(): ReturnType<typeof within> {
	const inspectorPane = document.querySelector(".inspector");
	expect(inspectorPane).toBeInstanceOf(HTMLElement);
	return within(inspectorPane as HTMLElement);
}

type HeadObjectDetails = Awaited<ReturnType<BuckyApi["headObject"]>>;

const readmeDetails: HeadObjectDetails = {
	bucket: "example-backups",
	key: "README.md",
	escapedKey: "README.md",
	s3Uri: "s3://example-backups/README.md",
	size: 1200,
	contentType: "text/markdown",
	metadata: {},
};

const manifestDetails: HeadObjectDetails = {
	bucket: "example-backups",
	key: "manifest.json",
	escapedKey: "manifest.json",
	s3Uri: "s3://example-backups/manifest.json",
	size: 3481,
	contentType: "application/json",
	metadata: {},
};

describe("object details flow", () => {
	installAppTestHooks();

	it("clears stale inspector details when row detail loading fails", async () => {
		const retryRequest = Promise.withResolvers<HeadObjectDetails>();
		const detailsError: NormalizedError = {
			category: "access-denied",
			title: "Permission denied",
			message: "The provider denied head object.",
			hint: "Check that the credentials allow s3:GetObject for the object key.",
		};
		const headObject = vi
			.fn()
			.mockResolvedValueOnce(manifestDetails)
			.mockRejectedValueOnce(detailsError)
			.mockReturnValueOnce(retryRequest.promise);
		await renderWithMockApi({ api: { headObject } });
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		await user.click(screen.getByText("manifest.json"));
		expect(await getInspectorView().findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

		await user.click(screen.getByText("README.md"));

		expect(await screen.findAllByText("The provider denied head object.")).not.toHaveLength(0);
		expect(getInspectorView().queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
		const inspectorView = getInspectorView();
		expect(inspectorView.getByText("Object details unavailable")).toBeInTheDocument();
		const retry = inspectorView.getByRole("button", {
			name: "Retry loading details for README.md",
		});
		retry.focus();
		await user.keyboard("{Enter}");
		expect(getInspectorView().getByRole("status", { name: "Loading details for README.md" })).toHaveFocus();
		const objectList = screen.getByLabelText("Object list");
		objectList.focus();
		act(() => setInspector(manifestDetails));
		expect(objectList).toHaveFocus();
		retryRequest.resolve(readmeDetails);
		expect(await getInspectorView().findByRole("heading", { name: "README.md" })).toHaveFocus();
	});

	it("marks the active bucket erroring when object detail loading fails from provider reachability", async () => {
		const detailsError: NormalizedError = {
			category: "network",
			title: "Provider offline",
			message: "The provider is offline.",
			hint: "Check the endpoint or network connection.",
		};
		const headObject = vi.fn().mockRejectedValueOnce(detailsError).mockResolvedValueOnce(readmeDetails);
		await renderWithMockApi({ api: { headObject } });
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		await user.click(screen.getByText("manifest.json"));

		expect(await screen.findAllByText("The provider is offline.")).not.toHaveLength(0);
		let bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
		expect(bucketButton).not.toHaveTextContent("The provider is offline.");

		await user.click(screen.getByText("README.md"));

		expect(await getInspectorView().findByRole("heading", { name: "README.md" })).toBeInTheDocument();
		bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
		expect(within(bucketButton).queryByText("The provider is offline.")).not.toBeInTheDocument();
	});

	it("surfaces generic object detail failures without marking the bucket errored", async () => {
		const headObject = vi.fn().mockRejectedValueOnce("provider closed stream");
		await renderWithMockApi({ api: { headObject } });
		const user = userEvent.setup();

		await user.click(await screen.findByText("manifest.json"));

		expect(await screen.findAllByText("Object details failed.")).not.toHaveLength(0);
		expect(headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", false);
		const bucketButton = screen.getByRole("button", { name: "Open bucket example-backups" });
		expect(within(bucketButton).queryByText("Object details failed.")).not.toBeInTheDocument();
		const inspectorView = getInspectorView();
		expect(inspectorView.getByText("Object details unavailable")).toBeInTheDocument();
		expect(inspectorView.getByText("Object details failed.")).toBeInTheDocument();
		expect(inspectorView.queryByRole("button", { name: "Preview object" })).not.toBeInTheDocument();
		expect(screen.getByText("README.md")).toBeInTheDocument();
		expect(screen.queryByText("provider closed stream")).not.toBeInTheDocument();
	});

	it("ignores stale row detail responses from older selections", async () => {
		const manifestRequest = Promise.withResolvers<HeadObjectDetails>();
		const readmeRequest = Promise.withResolvers<HeadObjectDetails>();
		const headObject = vi.fn((_connection, _bucket, key) =>
			key === "manifest.json" ? manifestRequest.promise : readmeRequest.promise,
		);
		await renderWithMockApi({ api: { headObject } });
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		await user.click(screen.getByText("manifest.json"));
		await waitFor(() =>
			expect(headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", false),
		);
		let inspectorView = getInspectorView();
		expect(inspectorView.getByRole("status", { name: "Loading details for manifest.json" })).toBeInTheDocument();
		expect(inspectorView.queryByRole("button", { name: "Preview object" })).not.toBeInTheDocument();
		await user.click(screen.getByText("README.md"));

		inspectorView = getInspectorView();
		expect(inspectorView.getByRole("status", { name: "Loading details for README.md" })).toBeInTheDocument();
		expect(inspectorView.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
		expect(inspectorView.queryByRole("button", { name: "Preview object" })).not.toBeInTheDocument();
		readmeRequest.resolve(readmeDetails);
		expect(await getInspectorView().findByRole("heading", { name: "README.md" })).toBeInTheDocument();
		manifestRequest.resolve(manifestDetails);

		await waitFor(() =>
			expect(getInspectorView().queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument(),
		);
		expect(screen.getByRole("heading", { name: "README.md" })).toBeInTheDocument();
	});

	it("composes the compact object summary and actions before the details accordion", async () => {
		await renderWithMockApi();
		const user = userEvent.setup();

		await user.click(await screen.findByText("manifest.json"));

		const inspectorView = getInspectorView();
		const heading = await inspectorView.findByRole("heading", { name: "manifest.json" });
		const summary = heading.closest('[data-slot="item"]');
		expect(summary).toHaveAttribute("data-size", "xs");
		expect(summary).toHaveAttribute("data-variant", "muted");
		expect(summary?.querySelector('[data-slot="item-header"]')).toContainElement(heading);

		const footer = summary?.querySelector('[data-slot="item-footer"]');
		const primaryActions = inspectorView.getByRole("group", {
			name: "Primary object actions",
		});
		expect(primaryActions).toHaveAttribute("data-slot", "button-group");
		expect(footer).toContainElement(primaryActions);
		const moreActions = inspectorView.getByRole("button", { name: "More object actions" });
		expect(footer).toContainElement(moreActions);
		const identityActions = inspectorView.getByRole("group", { name: "Copy object identity" });
		expect(footer).toContainElement(identityActions);
		expect(within(identityActions).getByRole("button", { name: "Copy key" })).toBeVisible();
		expect(within(identityActions).getByRole("button", { name: "Copy S3 URI" })).toBeVisible();
		await user.click(moreActions);
		expect(screen.queryByRole("menuitem", { name: "Copy raw key" })).not.toBeInTheDocument();
		expect(screen.queryByRole("menuitem", { name: "Copy S3 URI" })).not.toBeInTheDocument();
		await user.keyboard("{Escape}");

		const overviewTrigger = inspectorView.getByRole("button", { name: "Overview" });
		expect(overviewTrigger.closest('[data-slot="accordion"]')).toHaveAttribute("data-slot", "accordion");
	});

	it("renders provider HEAD metadata headers and versioning warnings in the inspector", async () => {
		await renderWithMockApi({
			api: {
				headObject: vi.fn(async () => ({
					...manifestDetails,
					lastModified: "2026-06-05T03:15:00.000Z",
					etag: "3fb17d47-1",
					checksum: {},
					storageClass: "Standard",
					contentDisposition: 'attachment; filename="manifest.json"',
					contentEncoding: "gzip",
					cacheControl: "max-age=3600",
					metadata: { owner: "ops" },
					versioningWarning:
						"This bucket is versioned. Deletes create delete markers and metadata rewrites create new versions.",
				})),
			},
		});
		const user = userEvent.setup();

		await user.click(await screen.findByText("manifest.json"));

		const inspectorView = getInspectorView();
		const alert = await inspectorView.findByRole("alert");
		expect(alert).toHaveAttribute("data-slot", "alert");
		expect(alert).toHaveTextContent("Versioning notice");
		expect(
			inspectorView.getByText(/Deletes create delete markers and metadata rewrites create new versions/u),
		).toBeInTheDocument();
		const overviewTrigger = inspectorView.getByRole("button", { name: "Overview" });
		expect(alert.compareDocumentPosition(overviewTrigger)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);

		await user.click(inspectorView.getByRole("button", { name: "HTTP metadata" }));
		expect(inspectorView.getByText("Content disposition")).toBeInTheDocument();
		expect(inspectorView.getByText('attachment; filename="manifest.json"')).toBeInTheDocument();
		expect(inspectorView.getByText("Content encoding")).toBeInTheDocument();
		expect(inspectorView.getByText("gzip")).toBeInTheDocument();
		expect(inspectorView.getByText("Cache control")).toBeInTheDocument();
		expect(inspectorView.getByText("max-age=3600")).toBeInTheDocument();
	});

	it("keeps object actions available on erroring connections until operations fail", async () => {
		const connection = makeSnapshot(makeState()).config.connections[0]!;
		await renderWithMockApi({
			config: {
				connections: [
					{
						...connection,
						status: "error",
						lastValidation: {
							ok: false,
							checkedAt: "2026-06-06T00:00:00.000Z",
							message: "Validation failed.",
							error: {
								category: "access-denied",
								title: "Permission denied",
								message: "List access was denied.",
								hint: "Check the bucket policy.",
							},
						},
					},
				],
			},
		});
		const user = userEvent.setup();

		await user.click(await screen.findByText("manifest.json"));

		const inspectorView = getInspectorView();
		expect(inspectorView.getByRole("button", { name: "Download" })).toBeEnabled();
		expect(inspectorView.getByRole("button", { name: "Preview object" })).toBeEnabled();
		inspectorView.getByRole("button", { name: "More object actions" }).focus();
		await user.keyboard("{ArrowDown}");
		for (const action of ["Move selection", "Delete object", "Edit tags", "Rewrite metadata", "Create presigned URL"]) {
			expect(screen.getByRole("menuitem", { name: action })).toBeEnabled();
		}
	});

	it("surfaces clipboard failures for object identity copy actions", async () => {
		await renderWithMockApi();
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText");

		await user.click(await screen.findByText("manifest.json"));
		expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

		writeText.mockRejectedValueOnce(new Error("Clipboard denied."));
		await user.click(getInspectorView().getByRole("button", { name: "Copy key" }));
		expect(await screen.findAllByText("Copy raw key failed: Clipboard denied.")).not.toHaveLength(0);

		writeText.mockRejectedValueOnce("Clipboard service unavailable.");
		await user.click(
			within(getInspectorView().getByRole("group", { name: "Copy object identity" })).getByRole("button", {
				name: "Copy S3 URI",
			}),
		);
		expect(await screen.findAllByText("Copy S3 URI failed: Clipboard service unavailable.")).not.toHaveLength(0);

		writeText.mockRejectedValueOnce(new Error());
		await user.keyboard("{Control>}a{/Control}");
		await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
		expect(await screen.findAllByText("Copy 3 selected keys failed: Action failed.")).not.toHaveLength(0);
	});

	it("does not surface clipboard failures after active tab changes", async () => {
		let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const copyResult = Promise.withResolvers<void>();
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText").mockReturnValueOnce(copyResult.promise);
		await renderWithMockApi({
			appState: initialState,
			api: {
				onSnapshotChanged: vi.fn((callback) => {
					pushSnapshot = callback;
					return () => undefined;
				}),
			},
		});

		await user.click(await screen.findByText("manifest.json"));
		expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();

		await user.click(getInspectorView().getByRole("button", { name: "Copy key" }));
		await waitFor(() => expect(writeText).toHaveBeenCalledWith("manifest.json"));
		await waitFor(() => expect(pushSnapshot).toBeDefined());
		act(() => {
			pushSnapshot?.(switchedSnapshot);
		});
		await act(async () => {
			copyResult.reject(new Error("Clipboard denied."));
			await copyResult.promise.catch(() => undefined);
		});

		expect(await screen.findByText("Copy context changed. Repeat the copy action to continue.")).toBeInTheDocument();
		expect(screen.queryByText("Copy raw key failed: Clipboard denied.")).toBeNull();
	});

	it("copies bucket, key, and S3 URI fields for prefix and batch selections", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText");

		await user.click(await screen.findByText("configs"));

		expect(await screen.findByRole("heading", { name: "configs/" })).toBeInTheDocument();
		expect(screen.getByText("s3://example-backups/configs/")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
		expect(writeText).toHaveBeenLastCalledWith("example-backups");

		await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
		expect(writeText).toHaveBeenLastCalledWith("configs/");

		await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));
		expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/configs/");

		vi.mocked(api.headObject).mockClear();
		screen.getByLabelText("Object list").focus();
		await user.keyboard("{Control>}a{/Control}");

		expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();
		expect(screen.getByText("configs/")).toBeInTheDocument();
		expect(api.headObject).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
		expect(writeText).toHaveBeenLastCalledWith("configs/\nmanifest.json\nREADME.md");
		expect(await screen.findByText("3 selected keys copied")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));
		expect(writeText).toHaveBeenLastCalledWith(
			"s3://example-backups/configs/\ns3://example-backups/manifest.json\ns3://example-backups/README.md",
		);
	});

	it("copies inspector metadata fields such as the ETag through the field copy buttons", async () => {
		await renderWithMockApi({
			api: {
				headObject: vi.fn(async () => ({
					...manifestDetails,
					etag: '"d41d8cd98f00b204e9800998ecf8427e"',
				})),
			},
		});
		const user = userEvent.setup();
		const writeText = vi.spyOn(navigator.clipboard, "writeText");
		await user.click(await screen.findByText("manifest.json"));
		const inspectorView = getInspectorView();
		await inspectorView.findByRole("heading", { name: "manifest.json" });

		await user.click(inspectorView.getByRole("button", { name: "Integrity" }));
		await user.click(inspectorView.getByRole("button", { name: "Copy ETag" }));

		await waitFor(() => expect(writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"'));
		expect(await screen.findByText("ETag copied")).toBeInTheDocument();
	});

	it("summarizes folder markers separately from object counts", async () => {
		await renderWithMockApi({
			api: {
				listPrefix: vi.fn(async () => ({
					bucket: "example-backups",
					prefix: "",
					rows: [
						makeObjectRow({ key: "configs/", prefix: "", type: "prefix" }),
						makeObjectRow({ key: "logs/", prefix: "", type: "folder-marker", size: 0 }),
						makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 3481 }),
					],
					isTruncated: false,
					loadedCount: 3,
					statusMessage: "End of prefix.",
				})),
			},
		});
		const user = userEvent.setup();

		await screen.findByText("manifest.json");
		screen.getByLabelText("Object list").focus();
		await user.keyboard("{Control>}a{/Control}");

		const inspectorView = getInspectorView();
		expect(inspectorView.getByText("1 marker")).toBeInTheDocument();
		expect(inspectorView.getByText("logs/")).toBeInTheDocument();
		expect(inspectorView.getByText("Folder marker")).toBeInTheDocument();
	});
});
